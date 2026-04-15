import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database(path.join(__dirname, "pair-scenes.db"));
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    base TEXT,
    char_a TEXT,
    char_b TEXT,
    interaction TEXT,
    seed INTEGER,
    width INTEGER DEFAULT 1216,
    height INTEGER DEFAULT 832,
    has_refs INTEGER DEFAULT 0,
    image_filename TEXT,
    source_scene TEXT,
    notes TEXT DEFAULT '',
    favorited INTEGER DEFAULT 0,
    rating INTEGER DEFAULT 0,
    tag_issues TEXT DEFAULT '[]',
    analysis_model TEXT,
    analysis_raw TEXT,
    nai_payload TEXT,
    nsfw INTEGER DEFAULT 0,
    generation_time_ms INTEGER,
    created_at INTEGER DEFAULT (unixepoch())
  );
`);

// Migrations for existing DBs
const migrations = [
  "ALTER TABLE runs ADD COLUMN source_scene TEXT",
  "ALTER TABLE runs ADD COLUMN rating INTEGER DEFAULT 0",
  "ALTER TABLE runs ADD COLUMN tag_issues TEXT DEFAULT '[]'",
  "ALTER TABLE runs ADD COLUMN analysis_model TEXT",
  "ALTER TABLE runs ADD COLUMN analysis_raw TEXT",
  "ALTER TABLE runs ADD COLUMN nai_payload TEXT",
  "ALTER TABLE runs ADD COLUMN nsfw INTEGER DEFAULT 0",
  "ALTER TABLE runs ADD COLUMN generation_time_ms INTEGER",
];
for (const sql of migrations) {
  try { db.exec(sql); } catch {}
}

export default db;
