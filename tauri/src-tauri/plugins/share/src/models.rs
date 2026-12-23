use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
pub struct SharedText {
    pub text: Option<String>,
}
