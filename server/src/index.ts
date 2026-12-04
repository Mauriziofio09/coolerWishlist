import path from "node:path";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDb } from "./db.ts";

const config = loadConfig();
const db = openDb(path.join(config.dataDir, "wishlist.db"));

createApp(config, db).listen(config.port, (error) => {
  if (error) throw error;
  console.log(`Wishlist is running on port ${config.port}`);
});
