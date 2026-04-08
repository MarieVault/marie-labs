import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database(path.join(__dirname, "labs.db"));
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    scene_description TEXT,
    character_tags TEXT,
    scene_tags TEXT,
    composition_tags TEXT,
    negative_prompt TEXT,
    seed INTEGER,
    steps INTEGER DEFAULT 23,
    guidance REAL DEFAULT 5.0,
    sampler TEXT DEFAULT 'k_euler_ancestral',
    full_prompt TEXT,
    image_filename TEXT,
    created_at INTEGER DEFAULT (unixepoch()),
    favorited INTEGER DEFAULT 0
  );
`);

// Add favorited column if it doesn't exist (migration)
try { db.exec("ALTER TABLE runs ADD COLUMN favorited INTEGER DEFAULT 0"); } catch {}

export default db;
