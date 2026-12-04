import path from 'node:path';
import cron from 'node-cron';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db.ts';
import { download } from './scraper/fetchers/http.ts';
import { createScraper } from './scraper/index.ts';
import { createServices } from './services/index.ts';

const config = loadConfig();
const db = openDb(path.join(config.dataDir, 'wishlist.db'));
const web = { scrape: createScraper(config), download };
const services = createServices(config, db, web.scrape);

cron.schedule(config.checkSchedule, () => services.checker.checkAll(), {
  timezone: 'Europe/Zurich',
});

createApp(config, db, web, services).listen(config.port, (error) => {
  if (error) throw error;
  console.log(`Wishlist is running on port ${config.port}`);
});
