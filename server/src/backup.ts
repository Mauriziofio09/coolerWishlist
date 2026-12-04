// Writes a consistent copy of the database to <data>/backups, safe while the app is running.
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { loadConfig } from "./config.ts";

const { dataDir } = loadConfig();
const dir = path.join(dataDir, "backups");
fs.mkdirSync(dir, { recursive: true });
const target = path.join(
  dir,
  `wishlist-${new Date().toISOString().replaceAll(":", "-")}.db`,
);
await new Database(path.join(dataDir, "wishlist.db"), {
  fileMustExist: true,
}).backup(target);
console.log(target);
