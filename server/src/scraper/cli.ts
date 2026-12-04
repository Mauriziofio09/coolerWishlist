// Shows what can be read from a product page: npm run scrape -- <link>
import { createScraper } from './index.ts';
import { cleanUrl } from './url.ts';

const url = cleanUrl(process.argv[2] ?? '');
if (!url) throw new Error('Usage: npm run scrape -- https://...');
try {
  console.log(await createScraper({ playwright: process.env.PLAYWRIGHT === 'true' })(url));
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
