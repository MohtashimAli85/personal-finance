use std::path::PathBuf;

const RELEASE_ID: &str = "com.personal-finance.app";
const DEV_ID: &str = "com.personal-finance.dev";

pub fn data_dir(app_data: PathBuf) -> PathBuf {
    data_dir_for(app_data, cfg!(debug_assertions))
}

pub fn data_dir_for(app_data: PathBuf, debug: bool) -> PathBuf {
    if debug {
        app_data.with_file_name(DEV_ID)
    } else {
        app_data
    }
}

pub fn secret_service() -> &'static str {
    secret_service_for(cfg!(debug_assertions))
}

pub fn secret_service_for(debug: bool) -> &'static str {
    if debug {
        DEV_ID
    } else {
        RELEASE_ID
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_keeps_app_data_dir_and_service() {
        let app_data = PathBuf::from("/Users/x/Library/Application Support/com.personal-finance.app");
        assert_eq!(data_dir_for(app_data.clone(), false), app_data);
        assert_eq!(secret_service_for(false), "com.personal-finance.app");
    }

    #[test]
    fn debug_uses_sibling_dev_dir_and_service() {
        let app_data = PathBuf::from("/Users/x/Library/Application Support/com.personal-finance.app");
        assert_eq!(
            data_dir_for(app_data, true),
            PathBuf::from("/Users/x/Library/Application Support/com.personal-finance.dev")
        );
        assert_eq!(secret_service_for(true), "com.personal-finance.dev");
    }
}
