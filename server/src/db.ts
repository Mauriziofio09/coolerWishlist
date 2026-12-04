import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const migrationsDir = path.join(import.meta.dirname, "../migrations");

export type Db = Database.Database;

export function openDb(file: string): Db {
  if (file !== ":memory:")
    fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

/** Runs each NNN_name.sql newer than the version stored in the database file. */
function migrate(db: Db) {
  const current = db.pragma("user_version", { simple: true }) as number;
  const files = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const name of files) {
    const version = parseInt(name, 10);
    if (version <= current) continue;
    db.transaction(() => {
      db.exec(fs.readFileSync(path.join(migrationsDir, name), "utf8"));
      db.pragma(`user_version = ${version}`);
    })();
    console.log(`Applied migration ${name}`);
  }
}
