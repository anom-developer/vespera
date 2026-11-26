use crate::models::{ActivityLogSummary, AppSettings, HourlyActivity, Snapshot, WindowContext};
use chrono::{Local, TimeZone};
use rusqlite::{params, Connection, OptionalExtension};
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn init(db_path: PathBuf) -> Result<Self, String> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("Failed to create db dir: {e}"))?;
        }
        let conn = Connection::open(&db_path).map_err(|e| format!("Failed to open SQLite: {e}"))?;

        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS snapshots (
                id TEXT PRIMARY KEY,
                created_at INTEGER NOT NULL,
                raw_note TEXT,
                ai_title TEXT NOT NULL,
                ai_next_step TEXT NOT NULL,
                ai_tags TEXT,
                windows_json TEXT NOT NULL,
                is_restored INTEGER DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp INTEGER NOT NULL,
                app_name TEXT NOT NULL,
                window_title TEXT,
                duration_sec INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            ",
        )
        .map_err(|e| format!("Failed to initialize schema: {e}"))?;

        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn insert_snapshot(&self, snapshot: &Snapshot) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tags_json = serde_json::to_string(&snapshot.ai_tags).map_err(|e| e.to_string())?;
        let windows_json = serde_json::to_string(&snapshot.windows).map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO snapshots (id, created_at, raw_note, ai_title, ai_next_step, ai_tags, windows_json, is_restored)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                snapshot.id,
                snapshot.created_at,
                snapshot.raw_note,
                snapshot.ai_title,
                snapshot.ai_next_step,
                tags_json,
                windows_json,
                if snapshot.is_restored { 1 } else { 0 }
            ],
        )
        .map_err(|e| format!("Failed to insert snapshot: {e}"))?;
        Ok(())
    }

    pub fn list_snapshots(&self, query: Option<&str>) -> Result<Vec<Snapshot>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut results = Vec::new();
        let search = query.map(|q| format!("%{}%", q.trim().to_lowercase()));

        let sql = if search.as_ref().is_some_and(|s| s != "%%") {
            "SELECT id, created_at, raw_note, ai_title, ai_next_step, ai_tags, windows_json, is_restored
             FROM snapshots
             WHERE LOWER(ai_title) LIKE ?1
                OR LOWER(ai_next_step) LIKE ?1
                OR LOWER(COALESCE(raw_note, '')) LIKE ?1
                OR LOWER(COALESCE(ai_tags, '')) LIKE ?1
             ORDER BY created_at DESC"
        } else {
            "SELECT id, created_at, raw_note, ai_title, ai_next_step, ai_tags, windows_json, is_restored
             FROM snapshots
             ORDER BY created_at DESC"
        };

        let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
        let row_mapper = |row: &rusqlite::Row<'_>| -> rusqlite::Result<Snapshot> {
            let tags_str: Option<String> = row.get(5)?;
            let windows_str: String = row.get(6)?;
            let is_restored_int: i64 = row.get(7)?;
            let ai_tags: Vec<String> = tags_str
                .and_then(|s| serde_json::from_str(&s).ok())
                .unwrap_or_default();
            let windows: Vec<WindowContext> =
                serde_json::from_str(&windows_str).unwrap_or_default();

            Ok(Snapshot {
                id: row.get(0)?,
                created_at: row.get(1)?,
                raw_note: row.get(2)?,
                ai_title: row.get(3)?,
                ai_next_step: row.get(4)?,
                ai_tags,
                windows,
                is_restored: is_restored_int != 0,
            })
        };

        let rows = if let Some(ref pattern) = search.filter(|s| s != "%%") {
            stmt.query_map(params![pattern], row_mapper)
        } else {
            stmt.query_map([], row_mapper)
        }
        .map_err(|e| e.to_string())?;

        for row in rows {
            results.push(row.map_err(|e| e.to_string())?);
        }
        Ok(results)
    }

    pub fn get_latest_unrestored(&self) -> Result<Option<Snapshot>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT id, created_at, raw_note, ai_title, ai_next_step, ai_tags, windows_json, is_restored
             FROM snapshots
             WHERE is_restored = 0
             ORDER BY created_at DESC
             LIMIT 1",
            [],
            |row| {
                let tags_str: Option<String> = row.get(5)?;
                let windows_str: String = row.get(6)?;
                let is_restored_int: i64 = row.get(7)?;
                Ok(Snapshot {
                    id: row.get(0)?,
                    created_at: row.get(1)?,
                    raw_note: row.get(2)?,
                    ai_title: row.get(3)?,
                    ai_next_step: row.get(4)?,
                    ai_tags: tags_str
                        .and_then(|s| serde_json::from_str(&s).ok())
                        .unwrap_or_default(),
                    windows: serde_json::from_str(&windows_str).unwrap_or_default(),
                    is_restored: is_restored_int != 0,
                })
            },
        )
        .optional()
        .map_err(|e| e.to_string())
    }

    pub fn get_snapshot_by_id(&self, id: &str) -> Result<Option<Snapshot>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT id, created_at, raw_note, ai_title, ai_next_step, ai_tags, windows_json, is_restored
             FROM snapshots WHERE id = ?1",
            params![id],
            |row| {
                let tags_str: Option<String> = row.get(5)?;
                let windows_str: String = row.get(6)?;
                let is_restored_int: i64 = row.get(7)?;
                Ok(Snapshot {
                    id: row.get(0)?,
                    created_at: row.get(1)?,
                    raw_note: row.get(2)?,
                    ai_title: row.get(3)?,
                    ai_next_step: row.get(4)?,
                    ai_tags: tags_str
                        .and_then(|s| serde_json::from_str(&s).ok())
                        .unwrap_or_default(),
                    windows: serde_json::from_str(&windows_str).unwrap_or_default(),
                    is_restored: is_restored_int != 0,
                })
            },
        )
        .optional()
        .map_err(|e| e.to_string())
    }

    pub fn mark_restored(&self, id: &str) -> Result<(), String> {
        self.toggle_snapshot_restored(id, true)
    }

    pub fn toggle_snapshot_restored(&self, id: &str, is_restored: bool) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE snapshots SET is_restored = ?1 WHERE id = ?2",
            params![if is_restored { 1 } else { 0 }, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn update_snapshot(
        &self,
        id: &str,
        ai_title: &str,
        ai_next_step: &str,
        ai_tags: &[String],
        windows: &[WindowContext],
    ) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tags_json = serde_json::to_string(ai_tags).map_err(|e| e.to_string())?;
        let windows_json = serde_json::to_string(windows).map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE snapshots
             SET ai_title = ?1, ai_next_step = ?2, ai_tags = ?3, windows_json = ?4
             WHERE id = ?5",
            params![ai_title, ai_next_step, tags_json, windows_json, id],
        )
        .map_err(|e| format!("Failed to update snapshot: {e}"))?;
        Ok(())
    }

    pub fn delete_snapshot(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM snapshots WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Privacy rule: only aggregated app_name and duration_sec are written to activity_logs.
    /// Window titles remain strictly in RAM.
    pub fn log_activity(&self, timestamp: i64, app_name: &str, duration_sec: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO activity_logs (timestamp, app_name, window_title, duration_sec)
             VALUES (?1, ?2, NULL, ?3)",
            params![timestamp, app_name, duration_sec],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    fn today_start_unix() -> i64 {
        let now = Local::now();
        let naive = now.date_naive().and_hms_opt(0, 0, 0).unwrap();
        Local
            .from_local_datetime(&naive)
            .single()
            .map(|dt| dt.timestamp())
            .unwrap_or_else(|| now.timestamp() - 86400)
    }

    pub fn get_today_activity(&self) -> Result<Vec<ActivityLogSummary>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let start_ts = Self::today_start_unix();
        let mut stmt = conn
            .prepare(
                "SELECT app_name, SUM(duration_sec) as total_sec, MAX(timestamp) as last_ts
                 FROM activity_logs
                 WHERE timestamp >= ?1
                 GROUP BY app_name
                 ORDER BY total_sec DESC
                 LIMIT 12",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map(params![start_ts], |row| {
                Ok(ActivityLogSummary {
                    app_name: row.get(0)?,
                    total_duration_sec: row.get(1)?,
                    last_seen: row.get(2)?,
                })
            })
            .map_err(|e| e.to_string())?;

        let mut list = Vec::new();
        for row in rows {
            list.push(row.map_err(|e| e.to_string())?);
        }
        Ok(list)
    }

    pub fn get_today_hourly_activity(&self) -> Result<Vec<HourlyActivity>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let start_ts = Self::today_start_unix();
        let mut stmt = conn
            .prepare(
                "SELECT CAST(strftime('%H', timestamp, 'unixepoch', 'localtime') AS INTEGER) as hr,
                        SUM(duration_sec) as total_sec
                 FROM activity_logs
                 WHERE timestamp >= ?1
                 GROUP BY hr
                 ORDER BY hr ASC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map(params![start_ts], |row| {
                Ok(HourlyActivity {
                    hour: row.get::<_, u32>(0)?,
                    total_duration_sec: row.get(1)?,
                })
            })
            .map_err(|e| e.to_string())?;

        let mut list = Vec::new();
        for row in rows {
            list.push(row.map_err(|e| e.to_string())?);
        }
        Ok(list)
    }

    pub fn get_settings(&self) -> Result<AppSettings, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let raw: Option<String> = conn
            .query_row(
                "SELECT value FROM settings WHERE key = 'app_settings'",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;

        match raw {
            Some(json) => Ok(serde_json::from_str(&json).unwrap_or_default()),
            None => Ok(AppSettings::default()),
        }
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let json = serde_json::to_string(settings).map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('app_settings', ?1)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![json],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }
}
