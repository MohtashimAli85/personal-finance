use std::fmt::{self, Debug};
use std::sync::Arc;
use std::time::Duration;

use async_imap::types::{Fetch, NameAttribute};
use async_imap::{Client, Session};
use base64::Engine;
use futures_util::TryStreamExt;
use tokio::io::{AsyncRead, AsyncWrite};
use tokio::net::TcpStream;
use tokio::time::timeout;
use tokio_rustls::rustls::pki_types::ServerName;
use tokio_rustls::rustls::{ClientConfig, RootCertStore};
use tokio_rustls::TlsConnector;

pub const GMAIL_HOST: &str = "imap.gmail.com";
pub const GMAIL_PORT: u16 = 993;
pub const MAX_MESSAGES: u32 = 250;

const FETCH_QUERY: &str = "(UID RFC822 INTERNALDATE X-GM-MSGID)";
const HEADER_QUERY: &str = "(UID RFC822.HEADER)";
const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);
const OPERATION_TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MailErrorKind {
    Auth,
    Network,
    Tls,
    Timeout,
    FolderMissing,
    Protocol,
}

impl MailErrorKind {
    fn code(self) -> &'static str {
        match self {
            Self::Auth => "auth",
            Self::Network => "network",
            Self::Tls => "tls",
            Self::Timeout => "timeout",
            Self::FolderMissing => "folder_missing",
            Self::Protocol => "protocol",
        }
    }
}

/// A failure that the UI can tell apart without parsing server text. It never
/// carries credentials - only a fixed, readable description.
#[derive(Debug, Clone)]
pub struct MailError {
    kind: MailErrorKind,
    message: String,
}

impl MailError {
    fn new(kind: MailErrorKind, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
        }
    }

    fn auth() -> Self {
        Self::new(
            MailErrorKind::Auth,
            "Gmail rejected the email or app password. Check them, or create a new app password.",
        )
    }

    fn network() -> Self {
        Self::new(
            MailErrorKind::Network,
            "Couldn't reach Gmail. Check your connection and that IMAP is enabled.",
        )
    }

    fn tls() -> Self {
        Self::new(
            MailErrorKind::Tls,
            "Couldn't establish a secure connection to Gmail.",
        )
    }

    fn timeout() -> Self {
        Self::new(MailErrorKind::Timeout, "Gmail took too long to respond.")
    }

    fn folder_missing() -> Self {
        Self::new(
            MailErrorKind::FolderMissing,
            "That Gmail folder couldn't be opened.",
        )
    }

    fn protocol() -> Self {
        Self::new(
            MailErrorKind::Protocol,
            "Gmail sent a response this app couldn't read.",
        )
    }

    #[cfg(test)]
    pub fn kind(&self) -> MailErrorKind {
        self.kind
    }
}

impl fmt::Display for MailError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: {}", self.kind.code(), self.message)
    }
}

impl std::error::Error for MailError {}

impl serde::Serialize for MailError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

/// Connection details. Gmail is the default, but host/port are parameters so
/// the same code can talk to a local server in tests.
#[derive(Debug, Clone)]
pub struct ConnectRequest {
    pub host: String,
    pub port: u16,
    pub email: String,
    pub app_password: String,
}

#[derive(Debug, Clone)]
pub struct FetchRequest {
    pub connect: ConnectRequest,
    pub senders: Vec<String>,
    pub max_messages: u32,
    pub folder: Option<String>,
    pub since_date: Option<String>,
    pub since_uid: Option<u32>,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchedMessage {
    pub uid: u32,
    pub internal_date: Option<i64>,
    pub message_id: Option<String>,
    /// Decimal X-GM-MSGID. Kept as a string because it exceeds JavaScript's
    /// safe integer range; the UI converts it to the hex id it de-duplicates on.
    pub gmail_message_id: Option<String>,
    pub raw_base64: String,
}

#[derive(Debug, Clone)]
pub struct CandidatesRequest {
    pub connect: ConnectRequest,
    /// A Gmail search (X-GM-RAW) for messages that read like bank alerts.
    pub query: String,
    pub max_messages: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct SenderCandidate {
    pub name: Option<String>,
    pub address: String,
}

#[derive(Debug, Clone, Copy)]
pub(crate) struct Timeouts {
    pub connect: Duration,
    pub operation: Duration,
}

impl Default for Timeouts {
    fn default() -> Self {
        Self {
            connect: CONNECT_TIMEOUT,
            operation: OPERATION_TIMEOUT,
        }
    }
}

type TlsStream = tokio_rustls::client::TlsStream<TcpStream>;

pub async fn test_connection(request: ConnectRequest) -> Result<(), MailError> {
    let timeouts = Timeouts::default();
    let stream = connect_tls(&request.host, request.port, timeouts).await?;
    test_with_client(
        Client::new(stream),
        &request.email,
        &request.app_password,
        timeouts,
    )
    .await
}

pub async fn fetch(request: FetchRequest) -> Result<Vec<FetchedMessage>, MailError> {
    if request.senders.is_empty() {
        return Ok(Vec::new());
    }
    let timeouts = Timeouts::default();
    let stream = connect_tls(&request.connect.host, request.connect.port, timeouts).await?;
    fetch_with_client(Client::new(stream), &request, timeouts).await
}

pub async fn sender_candidates(
    request: CandidatesRequest,
) -> Result<Vec<SenderCandidate>, MailError> {
    let timeouts = Timeouts::default();
    let stream = connect_tls(&request.connect.host, request.connect.port, timeouts).await?;
    sender_candidates_with_client(Client::new(stream), &request, timeouts).await
}

pub(crate) async fn test_with_client<S>(
    client: Client<S>,
    email: &str,
    app_password: &str,
    timeouts: Timeouts,
) -> Result<(), MailError>
where
    S: AsyncRead + AsyncWrite + Unpin + Debug + Send,
{
    let mut session = login(client, email, app_password, timeouts).await?;
    let _ = timeout(timeouts.operation, session.logout()).await;
    Ok(())
}

pub(crate) async fn fetch_with_client<S>(
    client: Client<S>,
    request: &FetchRequest,
    timeouts: Timeouts,
) -> Result<Vec<FetchedMessage>, MailError>
where
    S: AsyncRead + AsyncWrite + Unpin + Debug + Send,
{
    let session = login(
        client,
        &request.connect.email,
        &request.connect.app_password,
        timeouts,
    )
    .await?;
    fetch_with_session(session, request, timeouts).await
}

pub(crate) async fn sender_candidates_with_client<S>(
    client: Client<S>,
    request: &CandidatesRequest,
    timeouts: Timeouts,
) -> Result<Vec<SenderCandidate>, MailError>
where
    S: AsyncRead + AsyncWrite + Unpin + Debug + Send,
{
    let mut session = login(
        client,
        &request.connect.email,
        &request.connect.app_password,
        timeouts,
    )
    .await?;
    open_folder(&mut session, None, timeouts).await?;

    let mut uids = match quotable(&request.query) {
        Some(query) => search(&mut session, &format!("X-GM-RAW \"{query}\""), timeouts).await?,
        None => Vec::new(),
    };
    uids.reverse();
    uids.truncate(effective_max(request.max_messages) as usize);

    let messages = fetch_uids(&mut session, &uids, HEADER_QUERY, timeouts).await?;
    let _ = timeout(timeouts.operation, session.logout()).await;
    Ok(messages.iter().filter_map(to_sender_candidate).collect())
}

async fn connect_tls(host: &str, port: u16, timeouts: Timeouts) -> Result<TlsStream, MailError> {
    let tcp = timeout(timeouts.connect, TcpStream::connect((host, port)))
        .await
        .map_err(|_| MailError::timeout())?
        .map_err(|_| MailError::network())?;
    let _ = tcp.set_nodelay(true);

    let roots = RootCertStore {
        roots: webpki_roots::TLS_SERVER_ROOTS.to_vec(),
    };
    let config = ClientConfig::builder()
        .with_root_certificates(roots)
        .with_no_client_auth();
    let connector = TlsConnector::from(Arc::new(config));
    let server_name = ServerName::try_from(host.to_string()).map_err(|_| MailError::tls())?;
    let stream = timeout(timeouts.connect, connector.connect(server_name, tcp))
        .await
        .map_err(|_| MailError::timeout())?
        .map_err(|_| MailError::tls())?;
    Ok(stream)
}

fn map_io_error(error: std::io::Error) -> MailError {
    match error.kind() {
        std::io::ErrorKind::InvalidData | std::io::ErrorKind::Other => MailError::protocol(),
        _ => MailError::network(),
    }
}

fn map_login_error(error: async_imap::error::Error) -> MailError {
    match error {
        async_imap::error::Error::No(_) | async_imap::error::Error::Bad(_) => MailError::auth(),
        async_imap::error::Error::Io(error) => map_io_error(error),
        async_imap::error::Error::ConnectionLost => MailError::network(),
        _ => MailError::protocol(),
    }
}

fn map_command_error(error: async_imap::error::Error) -> MailError {
    match error {
        async_imap::error::Error::No(_) => MailError::folder_missing(),
        async_imap::error::Error::Io(error) => map_io_error(error),
        async_imap::error::Error::ConnectionLost => MailError::network(),
        _ => MailError::protocol(),
    }
}

async fn login<S>(
    mut client: Client<S>,
    email: &str,
    app_password: &str,
    timeouts: Timeouts,
) -> Result<Session<S>, MailError>
where
    S: AsyncRead + AsyncWrite + Unpin + Debug + Send,
{
    let greeting = timeout(timeouts.operation, client.read_response())
        .await
        .map_err(|_| MailError::timeout())?
        .map_err(map_io_error)?;
    if greeting.is_none() {
        return Err(MailError::protocol());
    }

    match timeout(timeouts.operation, client.login(email, app_password)).await {
        Err(_) => Err(MailError::timeout()),
        Ok(Ok(session)) => Ok(session),
        Ok(Err((error, _client))) => Err(map_login_error(error)),
    }
}

async fn fetch_with_session<S>(
    mut session: Session<S>,
    request: &FetchRequest,
    timeouts: Timeouts,
) -> Result<Vec<FetchedMessage>, MailError>
where
    S: AsyncRead + AsyncWrite + Unpin + Debug + Send,
{
    open_folder(&mut session, request.folder.as_deref(), timeouts).await?;

    let mut uids = Vec::new();
    for sender in &request.senders {
        let Some(sender) = quotable(sender) else {
            continue;
        };
        let found = search(&mut session, &search_query(&sender, request), timeouts).await?;
        let keep = found.len().saturating_sub(MAX_MESSAGES as usize);
        uids.extend_from_slice(&found[keep..]);
    }

    uids.sort_unstable();
    uids.dedup();
    uids.reverse();
    let cap = effective_max(request.max_messages);
    uids.truncate(cap as usize);

    let messages = fetch_uids(&mut session, &uids, FETCH_QUERY, timeouts).await?;
    let _ = timeout(timeouts.operation, session.logout()).await;
    Ok(messages.iter().map(to_fetched_message).collect())
}

async fn open_folder<S>(
    session: &mut Session<S>,
    folder: Option<&str>,
    timeouts: Timeouts,
) -> Result<(), MailError>
where
    S: AsyncRead + AsyncWrite + Unpin + Debug + Send,
{
    let folder = match folder {
        Some(folder) => folder.to_string(),
        None => all_mail_or_inbox(session, timeouts).await?,
    };

    timeout(timeouts.operation, session.select(&folder))
        .await
        .map_err(|_| MailError::timeout())?
        .map_err(|error| match error {
            async_imap::error::Error::No(_) => MailError::folder_missing(),
            other => map_command_error(other),
        })?;
    Ok(())
}

/// UIDs matching `query`, oldest first.
async fn search<S>(
    session: &mut Session<S>,
    query: &str,
    timeouts: Timeouts,
) -> Result<Vec<u32>, MailError>
where
    S: AsyncRead + AsyncWrite + Unpin + Debug + Send,
{
    let found = timeout(timeouts.operation, session.uid_search(query))
        .await
        .map_err(|_| MailError::timeout())?
        .map_err(map_command_error)?;
    let mut found: Vec<u32> = found.into_iter().collect();
    found.sort_unstable();
    Ok(found)
}

async fn fetch_uids<S>(
    session: &mut Session<S>,
    uids: &[u32],
    query: &str,
    timeouts: Timeouts,
) -> Result<Vec<Fetch>, MailError>
where
    S: AsyncRead + AsyncWrite + Unpin + Debug + Send,
{
    if uids.is_empty() {
        return Ok(Vec::new());
    }
    let set = uids
        .iter()
        .map(u32::to_string)
        .collect::<Vec<_>>()
        .join(",");
    timeout(timeouts.operation, async {
        let stream = session.uid_fetch(&set, query).await?;
        stream.try_collect().await
    })
    .await
    .map_err(|_| MailError::timeout())?
    .map_err(map_command_error)
}

async fn all_mail_or_inbox<S>(
    session: &mut Session<S>,
    timeouts: Timeouts,
) -> Result<String, MailError>
where
    S: AsyncRead + AsyncWrite + Unpin + Debug + Send,
{
    let names: Vec<async_imap::types::Name> = timeout(timeouts.operation, async {
        let stream = session.list(None, Some("*")).await?;
        stream.try_collect().await
    })
    .await
    .map_err(|_| MailError::timeout())?
    .map_err(map_command_error)?;

    Ok(names
        .iter()
        .find(|name| name.attributes().contains(&NameAttribute::All))
        .map(|name| name.name().to_string())
        .unwrap_or_else(|| "INBOX".to_string()))
}

fn effective_max(requested: u32) -> u32 {
    match requested {
        0 => MAX_MESSAGES,
        value => value.min(MAX_MESSAGES),
    }
}

/// IMAP search takes these values as quoted strings. Reject anything that
/// could break out of the quotes instead of escaping it by hand.
fn quotable(value: &str) -> Option<String> {
    let value = value.trim();
    let valid = !value.is_empty()
        && value.len() <= 320
        && !value
            .chars()
            .any(|c| c == '"' || c == '\\' || c.is_control());
    valid.then(|| value.to_string())
}

fn search_query(sender: &str, request: &FetchRequest) -> String {
    let mut query = format!("FROM \"{sender}\"");
    if let Some(uid) = request.since_uid {
        query.push_str(&format!(" UID {uid}:*"));
    }
    if let Some(date) = request.since_date.as_deref().and_then(imap_date) {
        query.push_str(&format!(" SINCE {date}"));
    }
    query
}

/// Converts an ISO date (YYYY-MM-DD) to the `DD-Mon-YYYY` form IMAP expects.
fn imap_date(value: &str) -> Option<String> {
    const MONTHS: [&str; 12] = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let mut parts = value.split('-');
    let year: u32 = parts.next()?.parse().ok()?;
    let month: usize = parts.next()?.parse().ok()?;
    let day: u32 = parts.next()?.parse().ok()?;
    if parts.next().is_some() || !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    Some(format!("{day:02}-{}-{year:04}", MONTHS[month - 1]))
}

fn to_fetched_message(message: &Fetch) -> FetchedMessage {
    let raw = message.body().unwrap_or(&[]);
    let parsed = mail_parser::MessageParser::new().parse_headers(raw);
    FetchedMessage {
        uid: message.uid.unwrap_or(0),
        internal_date: message.internal_date().map(|date| date.timestamp_millis()),
        message_id: parsed
            .as_ref()
            .and_then(|parsed| parsed.message_id())
            .map(str::to_string),
        gmail_message_id: message.gmail_msg_id().map(u64::to_string),
        raw_base64: base64::engine::general_purpose::STANDARD.encode(raw),
    }
}

fn to_sender_candidate(message: &Fetch) -> Option<SenderCandidate> {
    let parsed = mail_parser::MessageParser::new().parse_headers(message.header()?)?;
    let from = parsed.from()?.first()?;
    Some(SenderCandidate {
        name: from
            .name()
            .filter(|name| !name.is_empty())
            .map(str::to_string),
        address: from.address()?.to_string(),
    })
}

#[cfg(test)]
mod tests;
