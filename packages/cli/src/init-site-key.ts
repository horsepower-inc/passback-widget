// `init --site <key>`: the key is public, so writing it into the plugin options needs no login.

import { apiBase } from './account';
import type { SiteOptions } from './site-options';

const KEY_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const DEFAULT_RELAY = 'https://api.passback.dev';

function isWebUrl(text: string): boolean {
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Asks until the answer is empty (the default) or an http(s) URL. */
async function askRelay(
  ask: (question: string) => Promise<string>,
  err: (line: string) => void,
): Promise<string> {
  for (;;) {
    const answer = (await ask(`Relay address [${DEFAULT_RELAY}]: `)).trim();
    if (answer === '') return DEFAULT_RELAY;
    if (isWebUrl(answer)) return answer;
    err('passback: the relay address must be an http or https URL.');
  }
}

/** True only for a 404 with {"known":false}; a failed check is undefined. */
async function unknownKey(url: string, fetchFn: typeof fetch): Promise<boolean | undefined> {
  try {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(5000) });
    return res.status === 200
      ? false
      : (res.status === 404 && (await res.json()).known === false) || undefined;
  } catch {
    return undefined;
  }
}

export async function keyedSite(
  key: string,
  env: { PASSBACK_API_URL?: string },
  io: { out: (line: string) => void; err: (line: string) => void },
  options: { api?: string; ask?: (question: string) => Promise<string>; fetch?: typeof fetch } = {},
): Promise<SiteOptions | undefined> {
  if (!KEY_PATTERN.test(key)) {
    io.err('passback: the site key may hold only letters, digits, underscore and dash.');
    return undefined;
  }
  const given = options.api || env.PASSBACK_API_URL;
  const chosen = given || (options.ask ? await askRelay(options.ask, io.err) : undefined);
  const endpoint = apiBase(chosen, env);
  const gone =
    options.fetch && (await unknownKey(`${endpoint}/v1/sites/${key}/known`, options.fetch));
  if (gone) {
    io.err(
      `${key} is not a site on ${endpoint}. If it is a staging site, run with --api <the staging relay address>.`,
    );
    return undefined;
  }
  if (gone === undefined && options.fetch) io.err(`passback: could not check ${key}.`);
  io.out(`Using site key ${key} with endpoint ${endpoint} (no login needed).`);
  return { siteKey: key, endpoint };
}
