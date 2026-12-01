use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::Connection;
use serde::Serialize;

const SECRET_SETTINGS_KEYS: &[&str] = &[
    "groq_api_key",
    "gemini_api_key",
    "anthropic_api_key",
    "openai_api_key",
    "mail_app_password",
];

const MIGRATIONS_TABLE: &str = "__drizzle_migrations";

const DROP_INCOME_TRIGGER: &str = "DROP TRIGGER IF EXISTS prevent_income_group_delete";

const CREATE_INCOME_TRIGGER: &str = "CREATE TRIGGER IF NOT EXISTS prevent_income_group_delete
BEFORE DELETE ON category_group
WHEN OLD.is_income = 1
BEGIN
  SELECT RAISE(ABORT, 'Income group cannot be deleted');
END;";

#[derive(Debug, Serialize)]
pub struct ImportResult {
    pub tables: Vec<ImportTableCount>,
    pub skipped_secret_keys: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct ImportTableCount {
    pub table: String,
    pub rows: u64,
}

#[derive(Debug, Serialize)]
pub struct ImportPlan {
    pub tables: Vec<ImportTableCount>,
    pub target_non_empty: bool,
    pub skipped_secret_keys: Vec<String>,
}

struct TempCopy {
    root: PathBuf,
}

impl TempCopy {
    fn create(source: &Path) -> Result<(Self, PathBuf), String> {
        if !source.is_file() {
            return Err(format!("source database not found: {}", source.display()));
        }
        let mut random = [0u8; 16];
        getrandom::fill(&mut random)
            .map_err(|error| format!("failed to create temp directory: {error}"))?;
        let root =
            std::env::temp_dir().join(format!("personal-finance-import-{}", hex::encode(random)));
        fs::create_dir_all(&root)
            .map_err(|error| format!("failed to create temp directory: {error}"))?;
        let copy = root.join("source.sqlite");
        fs::copy(source, &copy)
            .map_err(|error| format!("failed to copy source database: {error}"))?;
        let file_name = source
            .file_name()
            .map(|name| name.to_string_lossy().to_string())
            .ok_or_else(|| format!("invalid source path: {}", source.display()))?;
        for suffix in ["wal", "shm"] {
            let sibling = source.with_file_name(format!("{file_name}-{suffix}"));
            if sibling.is_file() {
                fs::copy(&sibling, root.join(format!("source.sqlite-{suffix}"))).map_err(
                    |error| {
                        format!(
                            "failed to copy source sibling {}: {error}",
                            sibling.display()
                        )
                    },
                )?;
            }
        }
        Ok((Self { root }, copy))
    }
}

impl Drop for TempCopy {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

pub fn build_plan(
    connection: &Connection,
    source_path: &Path,
    source_key: Option<&str>,
) -> Result<ImportPlan, String> {
    let (_temp, copy) = TempCopy::create(source_path)?;
    let target_tables = target_user_tables(connection)?;
    attach_source(connection, &copy, source_key)?;
    let result = (|| {
        verify_source_readable(connection, source_key.is_some())?;
        check_source_migrations(connection, &target_tables)?;
        let skipped = skipped_secret_keys(connection)?;
        let mut tables = Vec::new();
        for table in &target_tables {
            let source_columns = table_columns(connection, "old", table)?;
            if source_columns.is_empty() {
                continue;
            }
            tables.push(ImportTableCount {
                table: table.clone(),
                rows: source_row_count(
                    connection,
                    table,
                    &source_columns,
                    table == "app_settings",
                )?,
            });
        }
        let target_non_empty = target_has_rows(connection, &target_tables)?;
        Ok(ImportPlan {
            tables,
            target_non_empty,
            skipped_secret_keys: skipped,
        })
    })();
    let _ = connection.execute("DETACH DATABASE old", []);
    result
}

pub fn run_import(
    connection: &mut Connection,
    source_path: &Path,
    source_key: Option<&str>,
    replace: bool,
) -> Result<ImportResult, String> {
    let (_temp, copy) = TempCopy::create(source_path)?;
    let target_tables = target_user_tables(connection)?;
    attach_source(connection, &copy, source_key)?;
    let result = (|| {
        verify_source_readable(connection, source_key.is_some())?;
        check_source_migrations(connection, &target_tables)?;
        let skipped = skipped_secret_keys(connection)?;
        if !replace && target_has_rows(connection, &target_tables)? {
            return Err("target database is not empty; use replace to import anyway".to_string());
        }
        connection
            .execute_batch("BEGIN IMMEDIATE")
            .map_err(|error| format!("failed to begin import transaction: {error}"))?;
        let inner = (|| {
            connection
                .execute_batch("PRAGMA defer_foreign_keys = ON")
                .map_err(|error| format!("failed to defer foreign keys: {error}"))?;
            if replace {
                connection
                    .execute_batch(DROP_INCOME_TRIGGER)
                    .map_err(|error| format!("failed to drop income group trigger: {error}"))?;
                for table in &target_tables {
                    connection
                        .execute(
                            format!("DELETE FROM main.{}", quote_ident(table)).as_str(),
                            [],
                        )
                        .map_err(|error| {
                            format!("failed to clear target table {table}: {error}")
                        })?;
                }
                connection
                    .execute_batch(CREATE_INCOME_TRIGGER)
                    .map_err(|error| format!("failed to restore income group trigger: {error}"))?;
            }
            let mut tables = Vec::new();
            for table in &target_tables {
                let target_columns = table_columns(connection, "main", table)?;
                let source_columns = table_columns(connection, "old", table)?;
                let source_set: BTreeSet<_> =
                    source_columns.iter().map(|c| c.name.clone()).collect();
                let columns: Vec<String> = target_columns
                    .iter()
                    .map(|c| c.name.clone())
                    .filter(|name| source_set.contains(name))
                    .collect();
                if columns.is_empty() {
                    continue;
                }
                if source_table_exists(connection, table)? {
                    let column_list = columns
                        .iter()
                        .map(|c| quote_ident(c))
                        .collect::<Vec<_>>()
                        .join(", ");
                    let sql = format!(
                        "INSERT INTO main.{} ({column_list}) SELECT {column_list} FROM old.{}",
                        quote_ident(table),
                        quote_ident(table)
                    );
                    if table == "app_settings" {
                        insert_app_settings(connection, table, &columns)?;
                    } else {
                        connection
                            .execute(&sql, [])
                            .map_err(|error| format!("failed to import table {table}: {error}"))?;
                    }
                }
                let source_count =
                    source_row_count(connection, table, &source_columns, table == "app_settings")?;
                let target_count = target_row_count(connection, table)?;
                if source_count != target_count {
                    return Err(format!("row count mismatch in {table}: source {source_count}, target {target_count}"));
                }
                for column in columns.iter().filter(|name| {
                    target_columns
                        .iter()
                        .any(|c| &c.name == *name && integer_affinity(&c.sql_type))
                }) {
                    let source_sum =
                        integer_sum(connection, "old", table, column, table == "app_settings")?;
                    let target_sum = integer_sum(connection, "main", table, column, false)?;
                    if source_sum != target_sum {
                        return Err(format!("integer sum mismatch in {table}.{column}: source {source_sum}, target {target_sum}"));
                    }
                }
                tables.push(ImportTableCount {
                    table: table.clone(),
                    rows: source_count,
                });
            }
            verify_foreign_keys(connection)?;
            verify_integrity(connection)?;
            connection
                .execute_batch("COMMIT")
                .map_err(|error| format!("failed to commit import: {error}"))?;
            Ok(ImportResult {
                tables,
                skipped_secret_keys: skipped,
            })
        })();
        if inner.is_err() {
            let _ = connection.execute_batch("ROLLBACK");
        }
        inner
    })();
    let _ = connection.execute("DETACH DATABASE old", []);
    result
}

fn insert_app_settings(
    connection: &Connection,
    table: &str,
    columns: &[String],
) -> Result<(), String> {
    let column_list = columns
        .iter()
        .map(|c| quote_ident(c))
        .collect::<Vec<_>>()
        .join(", ");
    let key_col = if columns.iter().any(|c| c == "key") {
        quote_ident("key")
    } else {
        return Err("app_settings has no key column".to_string());
    };
    let sql = format!(
        "INSERT INTO main.{} ({column_list}) SELECT {column_list} FROM old.{} WHERE old.app_settings.{key_col} NOT IN ({})",
        quote_ident(table),
        quote_ident(table),
        secret_key_list()
    );
    connection
        .execute(&sql, [])
        .map(|_| ())
        .map_err(|error| format!("failed to import table app_settings: {error}"))
}

fn attach_source(
    connection: &Connection,
    copy: &Path,
    source_key: Option<&str>,
) -> Result<(), String> {
    let path = copy.to_string_lossy().replace('\'', "''");
    let key = match source_key {
        Some(passphrase) => format!("'{}'", passphrase.replace('\'', "''")),
        None => "''".to_string(),
    };
    connection
        .execute_batch(&format!("ATTACH DATABASE '{path}' AS old KEY {key}"))
        .map_err(|error| match error.sqlite_error_code() {
            Some(rusqlite::ErrorCode::NotADatabase) if source_key.is_some() => {
                crate::db::backup::WRONG_PASSPHRASE_MESSAGE.to_string()
            }
            _ => format!("failed to attach source database: {error}"),
        })
}

fn verify_source_readable(connection: &Connection, keyed: bool) -> Result<(), String> {
    let result: Result<i64, rusqlite::Error> =
        connection.query_row("SELECT count(*) FROM old.sqlite_master", [], |row| {
            row.get(0)
        });
    match result {
        Ok(_) => Ok(()),
        Err(error) => {
            if keyed {
                Err(crate::db::backup::WRONG_PASSPHRASE_MESSAGE.to_string())
            } else {
                Err(format!("failed to read source database: {error}"))
            }
        }
    }
}

fn check_source_migrations(
    connection: &Connection,
    _target_tables: &[String],
) -> Result<(), String> {
    if !source_table_exists_named(connection, "old", MIGRATIONS_TABLE)? {
        return Ok(());
    }
    let source_migrations = read_migrations(connection, "old", MIGRATIONS_TABLE)?;
    let target_migrations = read_migrations(connection, "main", MIGRATIONS_TABLE)?;
    for migration in &source_migrations {
        let known = target_migrations
            .iter()
            .any(|target| target.created_at == migration.created_at);
        if !known {
            return Err(format!(
                "source has migration created at {:?} that target doesn't know; newer source migrations are not supported",
                migration.created_at
            ));
        }
    }
    Ok(())
}

#[derive(Clone, PartialEq, Eq)]
struct Migration {
    hash: String,
    created_at: Option<i64>,
}

fn read_migrations(
    connection: &Connection,
    schema: &str,
    table: &str,
) -> Result<Vec<Migration>, String> {
    let sql = format!(
        "SELECT hash, created_at FROM {}.{}",
        quote_ident(schema),
        quote_ident(table)
    );
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| format!("failed to read migrations: {error}"))?;
    let rows = statement
        .query_map([], |row| {
            Ok(Migration {
                hash: row.get(0)?,
                created_at: row.get(1)?,
            })
        })
        .map_err(|error| format!("failed to read migrations: {error}"))?;
    let mut result = Vec::new();
    for row in rows {
        result.push(row.map_err(|error| format!("failed to read migrations: {error}"))?);
    }
    Ok(result)
}

fn source_table_exists(connection: &Connection, table: &str) -> Result<bool, String> {
    source_table_exists_named(connection, "old", table)
}

fn source_table_exists_named(
    connection: &Connection,
    schema: &str,
    table: &str,
) -> Result<bool, String> {
    let sql = format!(
        "SELECT count(*) FROM {}.sqlite_master WHERE type = 'table' AND name = ?1",
        quote_ident(schema)
    );
    let count: i64 = connection
        .query_row(&sql, [table], |row| row.get(0))
        .map_err(|error| format!("failed to inspect source schema: {error}"))?;
    Ok(count > 0)
}

pub(crate) fn target_user_tables(connection: &Connection) -> Result<Vec<String>, String> {
    let mut statement = connection
        .prepare(
            "SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != ?1 ORDER BY name",
        )
        .map_err(|error| format!("failed to read target schema: {error}"))?;
    let rows = statement
        .query_map([MIGRATIONS_TABLE], |row| row.get::<_, String>(0))
        .map_err(|error| format!("failed to read target schema: {error}"))?;
    let mut tables = Vec::new();
    for row in rows {
        tables.push(row.map_err(|error| format!("failed to read target schema: {error}"))?);
    }
    Ok(tables)
}

fn target_has_rows(connection: &Connection, tables: &[String]) -> Result<bool, String> {
    for table in tables {
        let sql = format!(
            "SELECT EXISTS(SELECT 1 FROM main.{} LIMIT 1)",
            quote_ident(table)
        );
        let exists: i64 = connection
            .query_row(&sql, [], |row| row.get(0))
            .map_err(|error| format!("failed to inspect target table {table}: {error}"))?;
        if exists != 0 {
            return Ok(true);
        }
    }
    Ok(false)
}

#[derive(Clone)]
struct Column {
    name: String,
    sql_type: String,
}

fn table_columns(
    connection: &Connection,
    schema: &str,
    table: &str,
) -> Result<Vec<Column>, String> {
    let sql = format!(
        "PRAGMA {}.table_info({})",
        quote_ident(schema),
        quote_ident(table)
    );
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| format!("failed to read schema for {table}: {error}"))?;
    let rows = statement
        .query_map([], |row| {
            Ok(Column {
                name: row.get(1)?,
                sql_type: row.get(2)?,
            })
        })
        .map_err(|error| format!("failed to read schema for {table}: {error}"))?;
    let mut columns = Vec::new();
    for row in rows {
        columns.push(row.map_err(|error| format!("failed to read schema for {table}: {error}"))?);
    }
    Ok(columns)
}

fn source_row_count(
    connection: &Connection,
    table: &str,
    _source_columns: &[Column],
    exclude_secrets: bool,
) -> Result<u64, String> {
    if !source_table_exists(connection, table)? {
        return Ok(0);
    }
    let filter = if exclude_secrets {
        app_settings_filter("old")
    } else {
        String::new()
    };
    let sql = format!("SELECT count(*) FROM old.{}{filter}", quote_ident(table));
    let count: i64 = connection
        .query_row(&sql, [], |row| row.get(0))
        .map_err(|error| format!("failed to count source table {table}: {error}"))?;
    Ok(count as u64)
}

fn target_row_count(connection: &Connection, table: &str) -> Result<u64, String> {
    let sql = format!("SELECT count(*) FROM main.{}", quote_ident(table));
    let count: i64 = connection
        .query_row(&sql, [], |row| row.get(0))
        .map_err(|error| format!("failed to count target table {table}: {error}"))?;
    Ok(count as u64)
}

fn integer_sum(
    connection: &Connection,
    schema: &str,
    table: &str,
    column: &str,
    exclude_secrets: bool,
) -> Result<i64, String> {
    let filter = if exclude_secrets {
        app_settings_filter(schema)
    } else {
        String::new()
    };
    let sql = format!(
        "SELECT COALESCE(SUM({}), 0) FROM {}.{}{filter}",
        quote_ident(column),
        quote_ident(schema),
        quote_ident(table)
    );
    connection
        .query_row(&sql, [], |row| row.get(0))
        .map_err(|error| format!("failed to sum {table}.{column}: {error}"))
}

fn integer_affinity(sql_type: &str) -> bool {
    sql_type.to_ascii_uppercase().contains("INT")
}

fn app_settings_filter(schema: &str) -> String {
    format!(
        " WHERE {}.{}.{} NOT IN ({})",
        quote_ident(schema),
        quote_ident("app_settings"),
        quote_ident("key"),
        secret_key_list()
    )
}

fn secret_key_list() -> String {
    SECRET_SETTINGS_KEYS
        .iter()
        .map(|key| format!("'{key}'"))
        .collect::<Vec<_>>()
        .join(", ")
}

fn skipped_secret_keys(connection: &Connection) -> Result<Vec<String>, String> {
    if !source_table_exists_named(connection, "old", "app_settings")? {
        return Ok(Vec::new());
    }
    let list = secret_key_list();
    let sql = format!("SELECT key FROM old.app_settings WHERE key IN ({list}) ORDER BY key");
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| format!("failed to inspect skipped keys: {error}"))?;
    let rows = statement
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|error| format!("failed to inspect skipped keys: {error}"))?;
    let mut keys = Vec::new();
    for row in rows {
        keys.push(row.map_err(|error| format!("failed to inspect skipped keys: {error}"))?);
    }
    Ok(keys)
}

fn verify_foreign_keys(connection: &Connection) -> Result<(), String> {
    let mut statement = connection
        .prepare("PRAGMA foreign_key_check")
        .map_err(|error| format!("foreign key check failed: {error}"))?;
    let mut rows = statement
        .query([])
        .map_err(|error| format!("foreign key check failed: {error}"))?;
    if rows
        .next()
        .map_err(|error| format!("foreign key check failed: {error}"))?
        .is_some()
    {
        return Err("foreign_key_check returned rows".to_string());
    }
    Ok(())
}

fn verify_integrity(connection: &Connection) -> Result<(), String> {
    let result: String = connection
        .query_row("PRAGMA integrity_check", [], |row| row.get(0))
        .map_err(|error| format!("integrity check failed: {error}"))?;
    if result != "ok" {
        return Err(format!("integrity_check not ok: {result}"));
    }
    Ok(())
}

pub(crate) fn quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use rusqlite::params;

    const KEY: [u8; 32] = [7; 32];

    #[derive(serde::Deserialize)]
    struct JournalEntry {
        tag: String,
        when: i64,
        idx: i64,
    }

    #[derive(serde::Deserialize)]
    struct Journal {
        entries: Vec<JournalEntry>,
    }

    fn drizzle_dir() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../drizzle")
    }

    fn apply_migrations(connection: &Connection) {
        apply_migrations_up_to(connection, None);
    }

    pub(crate) fn apply_migrations_up_to(connection: &Connection, max_idx: Option<i64>) {
        let journal_text = fs::read_to_string(drizzle_dir().join("meta/_journal.json")).unwrap();
        let journal: Journal = serde_json::from_str(&journal_text).unwrap();
        connection
            .execute_batch("CREATE TABLE IF NOT EXISTS __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)")
            .unwrap();
        for entry in &journal.entries {
            if max_idx.is_some_and(|max| entry.idx > max) {
                continue;
            }
            let sql = fs::read_to_string(drizzle_dir().join(format!("{}.sql", entry.tag))).unwrap();
            for statement in sql.split("--> statement-breakpoint") {
                if statement.trim().is_empty() {
                    continue;
                }
                connection.execute_batch(statement).unwrap();
            }
            connection
                .execute(
                    "INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?1, ?2)",
                    params!["x", entry.when],
                )
                .unwrap();
        }
    }

    fn create_source(path: &Path) {
        let connection = Connection::open(path).unwrap();
        apply_migrations(&connection);
        connection
            .execute(
                "INSERT INTO accounts (id, name) VALUES ('a', 'Checking')",
                [],
            )
            .unwrap();
        connection
            .execute("INSERT INTO category_group (id, name, sort_order, is_income) VALUES ('g', 'Everyday', 1, 0)", [])
            .unwrap();
        connection
            .execute("INSERT INTO categories (id, name, group_id, sort_order) VALUES ('c', 'Food', 'g', 1)", [])
            .unwrap();
        connection
            .execute(
                "INSERT INTO transactions (id, account_id, category_id, payment, deposit, date, source, status) VALUES ('t1', 'a', 'c', 1250, NULL, '2026-01-01', 'manual', 'cleared')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO transactions (id, account_id, category_id, payment, deposit, date, source, status) VALUES ('t2', 'a', 'c', NULL, 5000, '2026-01-02', 'manual', 'cleared')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO app_settings (key, value) VALUES ('house_excluded_categories', '[]')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO app_settings (key, value) VALUES ('mail_email', 'user@example.com')",
                [],
            )
            .unwrap();
        connection
            .execute("INSERT INTO app_settings (key, value) VALUES ('groq_api_key', 'aGVsbG8gd29ybGQgZW5jcnlwdGVkIHNlY3JldA==')", [])
            .unwrap();
        connection
            .execute(
                "INSERT INTO app_settings (key, value) VALUES ('mail_app_password', 'YWJjZA==')",
                [],
            )
            .unwrap();
    }

    fn create_target(path: &Path) {
        let connection = Connection::open(path).unwrap();
        connection
            .pragma_update(None, "key", format!("x'{}'", hex::encode(KEY)))
            .unwrap();
        connection
            .query_row("SELECT count(*) FROM sqlite_master", [], |row| {
                row.get::<_, i64>(0)
            })
            .unwrap();
        apply_migrations(&connection);
    }

    fn open_target(path: &Path) -> Connection {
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

    fn sum(connection: &Connection, sql: &str) -> i64 {
        connection.query_row(sql, [], |row| row.get(0)).unwrap()
    }

    fn tempdir() -> tempfile::TempDir {
        tempfile::tempdir().unwrap()
    }

    #[test]
    fn import_happy_path_counts_and_amounts() {
        let dir = tempdir();
        let source = dir.path().join("source.sqlite");
        let target = dir.path().join("target.sqlite");
        create_source(&source);
        create_target(&target);
        let mut connection = open_target(&target);
        let result = run_import(&mut connection, &source, None, false).unwrap();
        let accounts = result
            .tables
            .iter()
            .find(|t| t.table == "accounts")
            .unwrap()
            .rows;
        let transactions = result
            .tables
            .iter()
            .find(|t| t.table == "transactions")
            .unwrap()
            .rows;
        let app_settings = result
            .tables
            .iter()
            .find(|t| t.table == "app_settings")
            .unwrap()
            .rows;
        assert_eq!(accounts, 1);
        assert_eq!(transactions, 2);
        assert_eq!(app_settings, 2);
        assert!(result
            .skipped_secret_keys
            .contains(&"groq_api_key".to_string()));
        assert!(result
            .skipped_secret_keys
            .contains(&"mail_app_password".to_string()));
        assert_eq!(
            sum(
                &connection,
                "SELECT COALESCE(SUM(payment),0) FROM transactions"
            ),
            1250
        );
        assert_eq!(
            sum(
                &connection,
                "SELECT COALESCE(SUM(deposit),0) FROM transactions"
            ),
            5000
        );
        assert_eq!(
            sum(
                &connection,
                "SELECT count(*) FROM app_settings WHERE key = 'mail_email'"
            ),
            1
        );
        assert_eq!(
            sum(
                &connection,
                "SELECT count(*) FROM app_settings WHERE key = 'groq_api_key'"
            ),
            0
        );
        assert_eq!(
            sum(
                &connection,
                "SELECT count(*) FROM app_settings WHERE key = 'mail_app_password'"
            ),
            0
        );
        let fk_ok: i64 = connection
            .query_row("SELECT count(*) FROM pragma_foreign_key_check", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(fk_ok, 0);
        let integrity: String = connection
            .query_row("PRAGMA integrity_check", [], |row| row.get(0))
            .unwrap();
        assert_eq!(integrity, "ok");
    }

    #[test]
    fn target_not_empty_refuses_unless_replace() {
        let dir = tempdir();
        let source = dir.path().join("source.sqlite");
        let target = dir.path().join("target.sqlite");
        create_source(&source);
        create_target(&target);
        let mut connection = open_target(&target);
        connection
            .execute(
                "INSERT INTO app_settings (key, value) VALUES ('existing', 'x')",
                [],
            )
            .unwrap();
        let err = run_import(&mut connection, &source, None, false).unwrap_err();
        assert!(err.contains("not empty"));
        let result = run_import(&mut connection, &source, None, true).unwrap();
        assert!(result.tables.iter().any(|t| t.table == "app_settings"));
        assert_eq!(
            sum(
                &connection,
                "SELECT count(*) FROM app_settings WHERE key = 'existing'"
            ),
            0
        );
    }

    #[test]
    fn newer_source_migration_refuses() {
        let dir = tempdir();
        let source = dir.path().join("source.sqlite");
        let target = dir.path().join("target.sqlite");
        create_source(&source);
        create_target(&target);
        let source_conn = Connection::open(&source).unwrap();
        source_conn.execute("INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('newer', 9999999999999)", []).unwrap();
        drop(source_conn);
        let mut connection = open_target(&target);
        let err = run_import(&mut connection, &source, None, false).unwrap_err();
        assert!(err.contains("newer"));
    }

    #[test]
    fn forced_failure_rolls_back() {
        let dir = tempdir();
        let source = dir.path().join("source.sqlite");
        let target = dir.path().join("target.sqlite");
        create_source(&source);
        create_target(&target);
        let mut connection = open_target(&target);
        connection
            .execute_batch("CREATE TRIGGER app_settings_reject BEFORE INSERT ON app_settings BEGIN SELECT RAISE(ABORT, 'forced'); END;")
            .unwrap();
        let err = run_import(&mut connection, &source, None, false).unwrap_err();
        assert!(err.contains("app_settings") || err.contains("forced"));
        assert_eq!(sum(&connection, "SELECT count(*) FROM app_settings"), 0);
        assert_eq!(sum(&connection, "SELECT count(*) FROM accounts"), 0);
        assert_eq!(sum(&connection, "SELECT count(*) FROM categories"), 0);
        assert_eq!(sum(&connection, "SELECT count(*) FROM transactions"), 0);
    }

    #[test]
    fn source_file_and_siblings_untouched() {
        let dir = tempdir();
        let source = dir.path().join("source.sqlite");
        let target = dir.path().join("target.sqlite");
        create_source(&source);
        create_target(&target);
        let wal = dir.path().join("source.sqlite-wal");
        let shm = dir.path().join("source.sqlite-shm");
        fs::write(&wal, b"wal-bytes").unwrap();
        fs::write(&shm, b"shm-bytes").unwrap();
        let source_before = fs::read(&source).unwrap();
        let wal_before = fs::read(&wal).unwrap();
        let shm_before = fs::read(&shm).unwrap();
        let mut connection = open_target(&target);
        run_import(&mut connection, &source, None, false).unwrap();
        assert_eq!(fs::read(&source).unwrap(), source_before);
        assert_eq!(fs::read(&wal).unwrap(), wal_before);
        assert_eq!(fs::read(&shm).unwrap(), shm_before);
    }
}

#[cfg(test)]
mod older_source_tests {
    use super::*;

    #[test]
    fn older_source_without_new_columns_imports_cleanly() {
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("source.sqlite");
        let target = dir.path().join("target.sqlite");

        let source_conn = Connection::open(&source).unwrap();
        super::tests::apply_migrations_up_to(&source_conn, Some(12));
        source_conn
            .execute(
                "INSERT INTO accounts (id, name) VALUES ('a', 'Checking')",
                [],
            )
            .unwrap();
        source_conn
            .execute(
                "INSERT INTO app_settings (key, value) VALUES ('k', 'v')",
                [],
            )
            .unwrap();
        drop(source_conn);

        let key = [7u8; 32];
        let mut target_conn = Connection::open(&target).unwrap();
        target_conn
            .pragma_update(None, "key", format!("x'{}'", hex::encode(key)))
            .unwrap();
        target_conn
            .query_row("SELECT count(*) FROM sqlite_master", [], |row| {
                row.get::<_, i64>(0)
            })
            .unwrap();
        super::tests::apply_migrations_up_to(&target_conn, None);
        target_conn
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();

        let result = run_import(&mut target_conn, &source, None, false).unwrap();
        assert!(result.tables.iter().any(|t| t.table == "accounts"));
        assert!(result.tables.iter().any(|t| t.table == "app_settings"));
    }
}
