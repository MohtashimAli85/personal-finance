use std::collections::HashSet;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use async_imap::Client;
use base64::Engine;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};

use super::{
    fetch_with_client, sender_candidates_with_client, test_with_client, CandidatesRequest,
    ConnectRequest, FetchRequest, MailErrorKind, SenderCandidate, Timeouts,
};

const RAW_MESSAGE: &str = "From: HBL Alerts <alerts@hbl.example>\r\n\
To: you@example.com\r\n\
Subject: Transaction alert\r\n\
Date: Mon, 23 Nov 2026 10:00:00 +0500\r\n\
Message-ID: <fixture-1@example>\r\n\
MIME-Version: 1.0\r\n\
Content-Type: text/plain; charset=utf-8\r\n\
\r\n\
Dear Customer, PKR 7,321.00 is Debited from your account xxx1234 with the following details: Merchant Name : FIXTURE MART Branch : MAIN BR Transaction Date : 23-Nov-2026 Transaction Time : 10:00";

#[derive(Clone)]
struct Script {
    login_ok: bool,
    folder_ok: bool,
    malformed: bool,
    silent_login: bool,
    uids: Vec<u32>,
    messages: Vec<(u32, String)>,
}

impl Default for Script {
    fn default() -> Self {
        Self {
            login_ok: true,
            folder_ok: true,
            malformed: false,
            silent_login: false,
            uids: vec![1],
            messages: vec![(1, RAW_MESSAGE.to_string())],
        }
    }
}

impl Script {
    fn respond(&self, line: &str) -> Option<Vec<u8>> {
        let mut parts = line.splitn(3, ' ');
        let tag = parts.next().unwrap_or("A0001");
        let command = parts.next().unwrap_or("").to_ascii_uppercase();
        let rest = parts.next().unwrap_or("");

        if self.silent_login && command == "LOGIN" {
            return None;
        }
        if self.malformed {
            return Some(b"this is not an IMAP response\r\n".to_vec());
        }

        let ok = || format!("{tag} OK done\r\n").into_bytes();
        match command.as_str() {
            "LOGIN" => Some(if self.login_ok {
                ok()
            } else {
                format!("{tag} NO [AUTHENTICATIONFAILED] invalid credentials\r\n").into_bytes()
            }),
            "LIST" => Some(
                format!(
                    "* LIST (\\HasNoChildren \\All) \"/\" \"[Gmail]/All Mail\"\r\n{tag} OK done\r\n"
                )
                .into_bytes(),
            ),
            "SELECT" => Some(if self.folder_ok {
                format!("* 3 EXISTS\r\n{tag} OK [READ-WRITE] done\r\n").into_bytes()
            } else {
                format!("{tag} NO no such folder\r\n").into_bytes()
            }),
            "UID" => {
                let mut sub = rest.splitn(2, ' ');
                let subcommand = sub.next().unwrap_or("").to_ascii_uppercase();
                let argument = sub.next().unwrap_or("");
                match subcommand.as_str() {
                    "SEARCH" => {
                        let ids = self
                            .uids
                            .iter()
                            .map(u32::to_string)
                            .collect::<Vec<_>>()
                            .join(" ");
                        Some(format!("* SEARCH {ids}\r\n{tag} OK done\r\n").into_bytes())
                    }
                    "FETCH" => {
                        let set: HashSet<u32> = argument
                            .split_whitespace()
                            .next()
                            .unwrap_or("")
                            .split(',')
                            .filter_map(|value| value.parse().ok())
                            .collect();
                        let headers_only = argument.contains("RFC822.HEADER");
                        let mut out = Vec::new();
                        for (seq, (uid, raw)) in self.messages.iter().enumerate() {
                            if !set.contains(uid) {
                                continue;
                            }
                            if headers_only {
                                let header =
                                    &raw[..raw.find("\r\n\r\n").map_or(raw.len(), |end| end + 4)];
                                out.extend_from_slice(
                                    format!(
                                        "* {} FETCH (UID {uid} RFC822.HEADER {{{}}}\r\n{header})\r\n",
                                        seq + 1,
                                        header.len()
                                    )
                                    .as_bytes(),
                                );
                                continue;
                            }
                            out.extend_from_slice(
                                format!(
                                    "* {} FETCH (UID {uid} RFC822 {{{}}}\r\n",
                                    seq + 1,
                                    raw.len()
                                )
                                .as_bytes(),
                            );
                            out.extend_from_slice(raw.as_bytes());
                            out.extend_from_slice(
                                b" INTERNALDATE \"23-Nov-2026 05:00:00 +0000\" X-GM-MSGID 1234567890123456789)\r\n",
                            );
                        }
                        out.extend_from_slice(format!("{tag} OK done\r\n").as_bytes());
                        Some(out)
                    }
                    _ => Some(ok()),
                }
            }
            "LOGOUT" => Some(format!("* BYE logging out\r\n{tag} OK done\r\n").into_bytes()),
            _ => Some(ok()),
        }
    }
}

struct FakeServer {
    addr: SocketAddr,
    task: tokio::task::JoinHandle<()>,
}

impl Drop for FakeServer {
    fn drop(&mut self) {
        self.task.abort();
    }
}

async fn spawn(script: Script) -> FakeServer {
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    let script = Arc::new(script);
    let task = tokio::spawn(async move {
        let Ok((stream, _)) = listener.accept().await else {
            return;
        };
        let (read, mut write) = stream.into_split();
        if write
            .write_all(b"* OK [CAPABILITY IMAP4rev1] fake ready\r\n")
            .await
            .is_err()
        {
            return;
        }
        let mut reader = BufReader::new(read);
        let mut line = String::new();
        loop {
            line.clear();
            match reader.read_line(&mut line).await {
                Ok(0) | Err(_) => break,
                Ok(_) => {}
            }
            if let Some(response) = script.respond(line.trim_end()) {
                if write.write_all(&response).await.is_err() {
                    break;
                }
            }
        }
    });
    FakeServer { addr, task }
}

fn connect() -> ConnectRequest {
    ConnectRequest {
        host: "127.0.0.1".to_string(),
        port: 0,
        email: "you@example.com".to_string(),
        app_password: "abcdefghijklmnop".to_string(),
    }
}

fn request(senders: &[&str], max_messages: u32, folder: Option<&str>) -> FetchRequest {
    FetchRequest {
        connect: connect(),
        senders: senders.iter().map(|value| value.to_string()).collect(),
        max_messages,
        folder: folder.map(str::to_string),
        since_date: None,
        since_uid: None,
    }
}

fn timeouts() -> Timeouts {
    Timeouts {
        connect: Duration::from_secs(2),
        operation: Duration::from_secs(2),
    }
}

async fn client_for(server: &FakeServer) -> Client<TcpStream> {
    let stream = TcpStream::connect(server.addr).await.expect("connect");
    Client::new(stream)
}

#[tokio::test]
async fn login_succeeds() {
    let server = spawn(Script::default()).await;
    let result = test_with_client(
        client_for(&server).await,
        "you@example.com",
        "abcdefghijklmnop",
        timeouts(),
    )
    .await;
    assert!(result.is_ok(), "{result:?}");
}

#[tokio::test]
async fn login_failure_is_reported_as_auth() {
    let server = spawn(Script {
        login_ok: false,
        ..Script::default()
    })
    .await;
    let error = test_with_client(
        client_for(&server).await,
        "you@example.com",
        "wrong-password",
        timeouts(),
    )
    .await
    .expect_err("login should fail");
    assert_eq!(error.kind(), MailErrorKind::Auth);
}

#[tokio::test]
async fn selects_all_mail_and_fetches_bodies() {
    let server = spawn(Script::default()).await;
    let messages = fetch_with_client(
        client_for(&server).await,
        &request(&["alerts@hbl.example"], 0, None),
        timeouts(),
    )
    .await
    .expect("fetch");
    assert_eq!(messages.len(), 1);
    let message = &messages[0];
    assert_eq!(message.uid, 1);
    assert_eq!(
        message.gmail_message_id.as_deref(),
        Some("1234567890123456789")
    );
    assert_eq!(message.message_id.as_deref(), Some("fixture-1@example"));
    assert!(message.internal_date.is_some());
    let raw = base64::engine::general_purpose::STANDARD
        .decode(&message.raw_base64)
        .expect("base64");
    assert!(String::from_utf8_lossy(&raw).contains("FIXTURE MART"));
}

#[tokio::test]
async fn missing_folder_is_reported() {
    let server = spawn(Script {
        folder_ok: false,
        ..Script::default()
    })
    .await;
    let error = fetch_with_client(
        client_for(&server).await,
        &request(&["alerts@hbl.example"], 0, None),
        timeouts(),
    )
    .await
    .expect_err("select should fail");
    assert_eq!(error.kind(), MailErrorKind::FolderMissing);
}

#[tokio::test]
async fn timeout_is_reported() {
    let server = spawn(Script {
        silent_login: true,
        ..Script::default()
    })
    .await;
    let error = test_with_client(
        client_for(&server).await,
        "you@example.com",
        "abcdefghijklmnop",
        Timeouts {
            connect: Duration::from_secs(2),
            operation: Duration::from_millis(200),
        },
    )
    .await
    .expect_err("login should time out");
    assert_eq!(error.kind(), MailErrorKind::Timeout);
}

#[tokio::test]
async fn malformed_response_is_reported() {
    let server = spawn(Script {
        malformed: true,
        ..Script::default()
    })
    .await;
    let error = test_with_client(
        client_for(&server).await,
        "you@example.com",
        "abcdefghijklmnop",
        timeouts(),
    )
    .await
    .expect_err("login should fail");
    assert_eq!(error.kind(), MailErrorKind::Protocol);
}

#[tokio::test]
async fn max_messages_caps_the_fetch() {
    let uids: Vec<u32> = (1..=300).collect();
    let messages = uids
        .iter()
        .map(|uid| (*uid, RAW_MESSAGE.to_string()))
        .collect();
    let server = spawn(Script {
        uids,
        messages,
        ..Script::default()
    })
    .await;
    let fetched = fetch_with_client(
        client_for(&server).await,
        &request(&["alerts@hbl.example"], 5, None),
        timeouts(),
    )
    .await
    .expect("fetch");
    assert_eq!(fetched.len(), 5);
    assert!(fetched.iter().all(|message| message.uid > 295));
}

#[tokio::test]
async fn sender_with_quotes_is_ignored() {
    let server = spawn(Script::default()).await;
    let messages = fetch_with_client(
        client_for(&server).await,
        &request(&["evil\" FROM \"*"], 0, None),
        timeouts(),
    )
    .await
    .expect("fetch");
    assert!(messages.is_empty());
}

#[tokio::test]
async fn sender_candidates_reads_from_headers() {
    let server = spawn(Script::default()).await;
    let candidates = sender_candidates_with_client(
        client_for(&server).await,
        &CandidatesRequest {
            connect: connect(),
            query: "newer_than:1y debited".to_string(),
            max_messages: 0,
        },
        timeouts(),
    )
    .await
    .expect("candidates");
    assert_eq!(
        candidates,
        vec![SenderCandidate {
            name: Some("HBL Alerts".to_string()),
            address: "alerts@hbl.example".to_string(),
        }]
    );
}

#[tokio::test]
async fn sender_candidates_rejects_a_query_with_quotes() {
    let server = spawn(Script::default()).await;
    let candidates = sender_candidates_with_client(
        client_for(&server).await,
        &CandidatesRequest {
            connect: connect(),
            query: "debited\" OR ALL".to_string(),
            max_messages: 0,
        },
        timeouts(),
    )
    .await
    .expect("candidates");
    assert!(candidates.is_empty());
}
