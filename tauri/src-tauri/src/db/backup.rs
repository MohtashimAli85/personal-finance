use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::Connection;

pub const PASSPHRASE_MIN_LEN: usize = 8;

pub const WRONG_PASSPHRASE_MESSAGE: &str =
    "Wrong passphrase, or this file isn't a Personal Finance backup.";

fn random_suffix() -> Result<String, String> {
    let mut random = [0u8; 8];
    getrandom::fill(&mut random).map_err(|error| format!("failed to create temp file: {error}"))?;
    Ok(hex::encode(random))
}

fn sql_quote_literal(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

fn canonical_or_absolute(path: &Path) -> PathBuf {
    if let Ok(canonical) = fs::canonicalize(path) {
        return canonical;
    }
    let file_name = path.file_name().map(|name| name.to_os_string());
    let parent = path.parent().unwrap_or_else(|| Path::new("."));
    let parent = fs::canonicalize(parent).unwrap_or_else(|_| parent.to_path_buf());
    match file_name {
        Some(name) => parent.join(name),
        None => parent,
    }
}

pub fn backup_database(
    connection: &Connection,
    destination: &Path,
    passphrase: &str,
    source_database: &Path,
) -> Result<(), String> {
    if passphrase.chars().count() < PASSPHRASE_MIN_LEN {
        return Err(format!(
            "passphrase must be at least {PASSPHRASE_MIN_LEN} characters"
        ));
    }
    if canonical_or_absolute(destination) == canonical_or_absolute(source_database) {
        return Err("backup destination must not be the live database file".to_string());
    }
    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("failed to create backup directory: {error}"))?;
    }
    let file_name = destination
        .file_name()
        .map(|name| name.to_string_lossy().to_string())
        .ok_or_else(|| format!("invalid backup path: {}", destination.display()))?;
    let temporary = destination.with_file_name(format!(".{file_name}.tmp-{}", random_suffix()?));
    let _ = fs::remove_file(&temporary);

    let attach = format!(
        "ATTACH DATABASE {} AS backup KEY {}",
        sql_quote_literal(&temporary.to_string_lossy()),
        sql_quote_literal(passphrase)
    );
    let outcome = (|| -> Result<(), String> {
        connection
            .execute_batch(&attach)
            .map_err(|error| format!("failed to attach backup destination: {error}"))?;
        connection
            .execute_batch("SELECT sqlcipher_export('backup')")
            .map_err(|error| format!("failed to write backup: {error}"))?;
        Ok(())
    })();
    let _ = connection.execute_batch("DETACH DATABASE backup");
    if let Err(error) = outcome {
        let _ = fs::remove_file(&temporary);
        return Err(error);
    }

    if destination.exists() {
        if let Err(error) = fs::remove_file(destination) {
            let _ = fs::remove_file(&temporary);
            return Err(format!("failed to replace existing backup file: {error}"));
        }
    }
    if let Err(error) = fs::rename(&temporary, destination) {
        let _ = fs::remove_file(&temporary);
        return Err(format!("failed to move backup into place: {error}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    const KEY: [u8; 32] = [7; 32];
    const PASSPHRASE: &str = "correct horse battery staple";

    fn apply_migrations(connection: &Connection) {
        crate::db::import::tests::apply_migrations_up_to(connection, None);
    }

    fn open_encrypted(path: &Path) -> Connection {
        let connection = Connection::open(path).unwrap();
        connection
            .pragma_update(None, "key", format!("x'{}'", hex::encode(KEY)))
            .unwrap();
        connection
            .query_row("SELECT count(*) FROM sqlite_master", [], |row| {
                row.get::<_, i64>(0)
            })
            .unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        connection
    }

    fn seed(connection: &Connection) {
        connection
            .execute(
                "INSERT INTO accounts (id, name) VALUES ('a', 'Checking')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO transactions (id, account_id, payment, date, source, status) VALUES ('t1', 'a', 1250, '2026-01-01', 'manual', 'cleared')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO transactions (id, account_id, deposit, date, source, status) VALUES ('t2', 'a', 5000, '2026-01-02', 'manual', 'cleared')",
                [],
            )
            .unwrap();
    }

    fn count(connection: &Connection, sql: &str) -> i64 {
        connection.query_row(sql, [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn backup_then_restore_round_trip_preserves_data() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("finance.sqlite");
        let backup_file = dir.path().join("personal-finance-2026-11-28.pfbackup");

        let connection = open_encrypted(&db);
        apply_migrations(&connection);
        seed(&connection);
        let before_count = count(&connection, "SELECT count(*) FROM transactions");
        let before_payment = count(
            &connection,
            "SELECT COALESCE(SUM(payment),0) FROM transactions",
        );
        let before_deposit = count(
            &connection,
            "SELECT COALESCE(SUM(deposit),0) FROM transactions",
        );

        backup_database(&connection, &backup_file, PASSPHRASE, &db).unwrap();
        assert!(backup_file.is_file());
        let header = std::fs::read(&backup_file).unwrap();
        assert!(!header.starts_with(b"SQLite format 3\0"));

        connection.execute("DELETE FROM transactions", []).unwrap();
        assert_eq!(count(&connection, "SELECT count(*) FROM transactions"), 0);

        let mut target = open_encrypted(&db);
        let result =
            crate::db::import::run_import(&mut target, &backup_file, Some(PASSPHRASE), true)
                .unwrap();
        assert!(result
            .tables
            .iter()
            .any(|t| t.table == "transactions" && t.rows == before_count as u64));
        assert_eq!(
            count(&target, "SELECT count(*) FROM transactions"),
            before_count
        );
        assert_eq!(
            count(&target, "SELECT COALESCE(SUM(payment),0) FROM transactions"),
            before_payment
        );
        assert_eq!(
            count(&target, "SELECT COALESCE(SUM(deposit),0) FROM transactions"),
            before_deposit
        );
        let integrity: String = target
            .query_row("PRAGMA integrity_check", [], |row| row.get(0))
            .unwrap();
        assert_eq!(integrity, "ok");
    }

    #[test]
    fn wrong_passphrase_fails_and_target_untouched() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("finance.sqlite");
        let backup_file = dir.path().join("backup.pfbackup");
        let connection = open_encrypted(&db);
        apply_migrations(&connection);
        seed(&connection);
        backup_database(&connection, &backup_file, PASSPHRASE, &db).unwrap();

        let mut target = open_encrypted(&db);
        let err = crate::db::import::run_import(
            &mut target,
            &backup_file,
            Some("wrong password entirely"),
            true,
        )
        .unwrap_err();
        assert_eq!(err, WRONG_PASSPHRASE_MESSAGE);
        assert_eq!(count(&target, "SELECT count(*) FROM transactions"), 2);

        let err =
            crate::db::import::build_plan(&target, &backup_file, Some("wrong password entirely"))
                .unwrap_err();
        assert_eq!(err, WRONG_PASSPHRASE_MESSAGE);
    }

    #[test]
    fn passphrase_min_length_enforced() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("finance.sqlite");
        let connection = open_encrypted(&db);
        apply_migrations(&connection);
        let err =
            backup_database(&connection, &dir.path().join("b.pfbackup"), "short", &db).unwrap_err();
        assert!(err.contains("at least"));
    }

    #[test]
    fn truncated_backup_refused_and_target_untouched() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("finance.sqlite");
        let backup_file = dir.path().join("backup.pfbackup");
        let connection = open_encrypted(&db);
        apply_migrations(&connection);
        seed(&connection);
        backup_database(&connection, &backup_file, PASSPHRASE, &db).unwrap();

        let mut bytes = std::fs::read(&backup_file).unwrap();
        bytes.truncate(bytes.len() / 2);
        std::fs::write(&backup_file, &bytes).unwrap();

        let mut target = open_encrypted(&db);
        let err = crate::db::import::run_import(&mut target, &backup_file, Some(PASSPHRASE), true)
            .unwrap_err();
        assert!(!err.is_empty());
        assert_eq!(count(&target, "SELECT count(*) FROM transactions"), 2);
    }

    #[test]
    fn newer_migration_backup_refused() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("finance.sqlite");
        let backup_file = dir.path().join("backup.pfbackup");
        let connection = open_encrypted(&db);
        apply_migrations(&connection);
        seed(&connection);
        backup_database(&connection, &backup_file, PASSPHRASE, &db).unwrap();

        let reopened = Connection::open(&backup_file).unwrap();
        reopened.pragma_update(None, "key", PASSPHRASE).unwrap();
        reopened
            .query_row("SELECT count(*) FROM sqlite_master", [], |row| {
                row.get::<_, i64>(0)
            })
            .unwrap();
        reopened.execute("INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('newer', 9999999999999)", []).unwrap();
        drop(reopened);

        let mut target = open_encrypted(&db);
        let err = crate::db::import::run_import(&mut target, &backup_file, Some(PASSPHRASE), true)
            .unwrap_err();
        assert!(err.contains("newer"), "{err}");
        assert_eq!(count(&target, "SELECT count(*) FROM transactions"), 2);
    }
}
