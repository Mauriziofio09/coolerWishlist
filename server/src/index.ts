import path from 'node:path';
import cron from 'node-cron';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db.ts';
import { download } from './scraper/fetchers/http.ts';
import { createScraper } from './scraper/index.ts';
import { createChecker } from './services/checker.ts';
import { createItems } from './services/items.ts';

const config = loadConfig();
const db = openDb(path.join(config.dataDir, 'wishlist.db'));

const web = { scrape: createScraper(config), download };
const checker = createChecker(createItems(db), web.scrape);

cron.schedule(config.checkSchedule, () => checker.checkAll(), { timezone: 'Europe/Zurich' });

createApp(config, db, web, checker).listen(config.port, (error) => {
  if (error) throw error;
  console.log(`Wishlist is running on port ${config.port}`);
});
