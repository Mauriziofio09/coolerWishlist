import { Agent, buildConnector, fetch } from 'undici';
import { RefusedError, ScrapeError } from '../types.ts';
import { checkHost, publicLookup } from './guard.ts';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/142.0.0.0 Safari/537.36';
const TIMEOUT_MS = 20_000;

// Every connection goes through here, including redirects.
const connect = buildConnector({ lookup: publicLookup, timeout: 10_000 });
const dispatcher = new Agent({
  connect(options, callback) {
    try {
      checkHost(options.hostname);
    } catch (error) {
      return callback(error as Error, null);
    }
    connect(options, callback);
  },
});

export function checkStatus(status: number) {
  if (status === 404 || status === 410) throw new ScrapeError("This page doesn't exist anymore.");
  if ([401, 403, 429, 503].includes(status)) {
    throw new RefusedError(`The shop refused the request (error ${status}).`);
  }
  if (status >= 400) throw new ScrapeError(`The shop answered with error ${status}.`);
}

interface Options {
  accept: string;
  maxBytes: number;
  cookies?: Record<string, string>;
}

export async function download(url: string, { accept, maxBytes, cookies = {} }: Options) {
  const cookie = Object.entries(cookies).map((pair) => pair.join('='));
  try {
    const response = await fetch(url, {
      dispatcher,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'User-Agent': USER_AGENT,
        Accept: accept,
        'Accept-Language': 'de-CH,de;q=0.9,en;q=0.8',
        ...(cookie.length && { Cookie: cookie.join('; ') }),
      },
    });
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body ?? []) {
      size += chunk.length;
      if (size > maxBytes) throw new ScrapeError('The page is too large to read.');
      chunks.push(chunk);
    }
    checkStatus(response.status);
    return { body: Buffer.concat(chunks), url: response.url };
  } catch (error) {
    // fetch() wraps errors from the connection.
    const cause = error instanceof TypeError ? error.cause : error;
    if (cause instanceof ScrapeError) throw cause;
    if (cause instanceof DOMException && cause.name === 'TimeoutError') {
      throw new ScrapeError("The shop didn't answer in time.");
    }
    throw new ScrapeError("Couldn't connect to the shop.", { cause });
  }
}
