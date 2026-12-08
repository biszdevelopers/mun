import "server-only";

import { database, readLimitedText } from "@biszmun/storage";
import { logServerError } from "@biszmun/storage/logging";

export function createRemoteAsset<T>(url: string, parse: (source: string) => T) {
  return async function read(): Promise<T | undefined> {
    let stored;
    try {
      const db = database();
      stored = (await db.query('SELECT * FROM remote_documents WHERE url=$1', [url])).rows[0];
      if (stored && Date.now() - stored.checked_at.getTime() < 300_000) return parse(stored.body.toString('utf8'));
      const headers: Record<string, string> = {};
      if (stored?.etag) headers['If-None-Match'] = stored.etag;
      if (stored?.last_modified) headers['If-Modified-Since'] = stored.last_modified;
      const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(3000) });
      if (response.ok) {
        const source = await readLimitedText(response);
        const value = parse(source);
        await db.query(`INSERT INTO remote_documents(url,body,etag,last_modified) VALUES($1,$2,$3,$4)
          ON CONFLICT(url) DO UPDATE SET body=$2,etag=$3,last_modified=$4,checked_at=now()`,
        [url, Buffer.from(source), response.headers.get('etag'), response.headers.get('last-modified')]);
        return value;
      }
      await response.body?.cancel();
      if (response.status !== 304) throw new Error(`HTTP ${response.status}`);
      await db.query('UPDATE remote_documents SET checked_at=now() WHERE url=$1', [url]);
    } catch (error) {
      logServerError(error, { app: 'showcase', status: 502, errorCode: 'remote_asset_unavailable', path: url });
    }
    if (!stored) return undefined;
    try { return parse(stored.body.toString('utf8')); } catch { return undefined; }
  };
}
