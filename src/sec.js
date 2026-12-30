// Talks to sec.gov: polite speed, a contact name on every request, and retries.
const BASE = process.env.SEC_BASE || 'https://www.sec.gov', DATA = process.env.SEC_BASE || 'https://data.sec.gov'; // company histories live on a second address
const SPEED = Number(process.env.WAIT_SCALE ?? 1); // tests set this to 0
const GAP_MS = 200; // 5 requests a second; the SEC allows 10
const TRIES = 6;

export const secUrl = (path) => (path.startsWith('/submissions/') ? DATA : BASE) + path;
export const publicUrl = (path) => 'https://www.sec.gov' + path;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms * SPEED));

export class HttpError extends Error {
  constructor(status, path) {
    super(`HTTP ${status} for ${path}`);
    this.status = status;
  }
}

export function createClient(contact, log = console.log) {
  let next = 0;
  let silent = false; // One page failed every time. The next ones get a single try until the SEC answers again, so that such a night ends in minutes, not hours.

  async function once(path) {
    const wait = next - Date.now();
    if (wait > 0) await sleep(wait);
    next = Date.now() + GAP_MS;
    const response = await fetch(secUrl(path), {
      headers: { 'User-Agent': contact },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new HttpError(response.status, path);
    }
    return response.text();
  }

  /** `accept` rejects a page that arrived but is cut off or is the wrong page. */
  return async function get(path, accept = () => true) {
    for (let attempt = 1; ; attempt++) {
      let answered = false;
      try {
        const text = await once(path);
        answered = true;
        silent = false;
        if (!accept(text)) throw new Error(`Incomplete or unexpected page for ${path}`);
        return text;
      } catch (error) {
        const blocked = error.status === 403 || error.status === 429;
        const last = silent ? 1 : blocked ? TRIES - 1 : TRIES;
        if (error.status === 404) throw error;
        if (attempt >= last) {
          silent ||= !answered;
          throw error;
        }
        if (blocked && attempt === 1) log('  The SEC is refusing requests. Check that the name and email in config.json are real. Blocks usually end after about 10 minutes.');
        const seconds = (blocked ? 30 : 1) * 2 ** attempt; // 2, 4, 8, 16, 32 seconds
        log(`  ${error.message}. Trying again in ${seconds} seconds (${attempt} of ${last - 1}).`);
        await sleep(seconds * 1000);
      }
    }
  };
}
