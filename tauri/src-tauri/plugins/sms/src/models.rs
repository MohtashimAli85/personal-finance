use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
pub struct SmsMessage {
    pub id: String,
    pub address: String,
    pub body: String,
    pub date: i64,
}

#[derive(Serialize, Deserialize)]
pub struct InboxResponse {
    pub messages: Vec<SmsMessage>,
}
