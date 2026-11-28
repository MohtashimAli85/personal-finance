use rusqlite::Connection;

pub const ERASE_CONFIRMATION_WORD: &str = "ERASE";

const CREATE_INCOME_TRIGGER: &str = "CREATE TRIGGER IF NOT EXISTS prevent_income_group_delete
BEFORE DELETE ON category_group
WHEN OLD.is_income = 1
BEGIN
  SELECT RAISE(ABORT, 'Income group cannot be deleted');
END;";

pub fn erase_all_data(connection: &mut Connection, confirm: &str) -> Result<(), String> {
    if confirm != ERASE_CONFIRMATION_WORD {
        return Err(format!(
            "erase requires typed confirmation {ERASE_CONFIRMATION_WORD}"
        ));
    }
    let tables = crate::db::import::target_user_tables(connection)?;
    connection
        .execute_batch("BEGIN IMMEDIATE")
        .map_err(|error| format!("failed to begin erase transaction: {error}"))?;
    let inner = (|| -> Result<(), String> {
        connection
            .execute_batch("PRAGMA defer_foreign_keys = ON")
            .map_err(|error| format!("failed to defer foreign keys: {error}"))?;
        connection
            .execute_batch("DROP TRIGGER IF EXISTS prevent_income_group_delete")
            .map_err(|error| format!("failed to drop income group trigger: {error}"))?;
        for table in &tables {
            connection
                .execute(
                    format!("DELETE FROM main.{}", crate::db::import::quote_ident(table)).as_str(),
                    [],
                )
                .map_err(|error| format!("failed to wipe table {table}: {error}"))?;
        }
        let has_sequence: i64 = connection
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'",
                [],
                |row| row.get(0),
            )
            .map_err(|error| format!("failed to inspect sqlite_sequence: {error}"))?;
        if has_sequence > 0 {
            connection
                .execute("DELETE FROM sqlite_sequence", [])
                .map_err(|error| format!("failed to reset sequences: {error}"))?;
        }
        Ok(())
    })();
    match inner {
        Ok(()) => connection
            .execute_batch(CREATE_INCOME_TRIGGER)
            .and_then(|_| connection.execute_batch("COMMIT"))
            .map_err(|error| format!("failed to commit erase: {error}")),
        Err(error) => {
            let _ = connection.execute_batch("ROLLBACK");
            Err(error)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    const KEY: [u8; 32] = [7; 32];

    fn open_encrypted(path: &std::path::Path) -> Connection {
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

    #[test]
    fn erase_requires_typed_word() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("finance.sqlite");
        let mut connection = open_encrypted(&db);
        crate::db::import::tests::apply_migrations_up_to(&connection, None);
        connection
            .execute(
                "INSERT INTO accounts (id, name) VALUES ('a', 'Checking')",
                [],
            )
            .unwrap();
        let err = erase_all_data(&mut connection, "erase").unwrap_err();
        assert!(err.contains(ERASE_CONFIRMATION_WORD));
        assert_eq!(
            connection
                .query_row::<i64, _, _>("SELECT count(*) FROM accounts", [], |row| row.get(0))
                .unwrap(),
            1
        );
    }

    #[test]
    fn erase_leaves_schema_and_key_intact() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("finance.sqlite");
        let mut connection = open_encrypted(&db);
        crate::db::import::tests::apply_migrations_up_to(&connection, None);
        connection
            .execute(
                "INSERT INTO accounts (id, name) VALUES ('a', 'Checking')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO app_settings (key, value) VALUES ('k', 'v')",
                [],
            )
            .unwrap();

        let schema_before: Vec<String> = connection
            .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
            .unwrap()
            .query_map([], |row| row.get(0))
            .unwrap()
            .map(|row| row.unwrap())
            .collect();
        let migrations_before: i64 = connection
            .query_row("SELECT count(*) FROM __drizzle_migrations", [], |row| {
                row.get(0)
            })
            .unwrap();

        erase_all_data(&mut connection, ERASE_CONFIRMATION_WORD).unwrap();

        let schema_after: Vec<String> = connection
            .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
            .unwrap()
            .query_map([], |row| row.get(0))
            .unwrap()
            .map(|row| row.unwrap())
            .collect();
        assert_eq!(schema_before, schema_after);
        assert_eq!(
            connection
                .query_row::<i64, _, _>("SELECT count(*) FROM __drizzle_migrations", [], |row| row
                    .get(0))
                .unwrap(),
            migrations_before
        );
        assert_eq!(
            connection
                .query_row::<i64, _, _>("SELECT count(*) FROM accounts", [], |row| row.get(0))
                .unwrap(),
            0
        );
        assert_eq!(
            connection
                .query_row::<i64, _, _>("SELECT count(*) FROM app_settings", [], |row| row.get(0))
                .unwrap(),
            0
        );

        let header = std::fs::read(&db).unwrap();
        assert!(!header.starts_with(b"SQLite format 3\0"));
        drop(connection);
        let reopened = open_encrypted(&db);
        assert!(
            reopened
                .query_row::<i64, _, _>("SELECT count(*) FROM sqlite_master", [], |row| row.get(0))
                .unwrap()
                > 0
        );
    }
}
