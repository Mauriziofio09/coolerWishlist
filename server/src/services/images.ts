import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from '../db.ts';
import type { download } from '../scraper/fetchers/http.ts';

export const MAX_IMAGE_BYTES = 10_000_000;
const UNUSED_MS = 24 * 60 * 60 * 1000;

/** Looks at the content, because servers often send the wrong type. No SVG: it can run scripts. */
function imageType(data: Buffer): string | null {
  const ascii = data.toString('latin1', 0, 12);
  if (ascii.startsWith('\xff\xd8\xff')) return 'jpg';
  if (ascii.startsWith('\x89PNG')) return 'png';
  if (ascii.startsWith('GIF8')) return 'gif';
  if (ascii.startsWith('RIFF') && ascii.endsWith('WEBP')) return 'webp';
  if (ascii.slice(4) === 'ftypavif') return 'avif';
  return null;
}

export function createImages(db: Db, dataDir: string, fetchImage: typeof download) {
  const dir = path.join(dataDir, 'images');
  fs.mkdirSync(dir, { recursive: true });

  /** Removes images of deleted items and of forms that were never saved. */
  function removeUnused() {
    const rows = db.prepare<[], string>('SELECT image_path FROM items').pluck().all();
    const used = new Set(rows);
    for (const name of fs.readdirSync(dir)) {
      const file = path.join(dir, name);
      if (!used.has(name) && Date.now() - fs.statSync(file).mtimeMs > UNUSED_MS)
        fs.unlinkSync(file);
    }
  }

  /** Returns the file name, or null if it isn't a supported image. */
  function save(data: Buffer): string | null {
    const type = imageType(data);
    if (!type) return null;
    removeUnused();
    const name = `${randomUUID()}.${type}`;
    fs.writeFileSync(path.join(dir, name), data);
    return name;
  }

  async function saveFromUrl(url: string): Promise<string | null> {
    try {
      const options = { accept: 'image/avif,image/webp,image/*', maxBytes: MAX_IMAGE_BYTES };
      return save((await fetchImage(url, options)).body);
    } catch (error) {
      console.warn(`Couldn't download image ${url}: ${(error as Error).message}`);
      return null;
    }
  }

  const exists = (name: string) =>
    /^[\w-]+\.[a-z]+$/.test(name) && fs.existsSync(path.join(dir, name));

  return { dir, save, saveFromUrl, exists };
}

export type Images = ReturnType<typeof createImages>;
