import type { Payload } from './payload';

// Limits: input values, authorization/cookie headers and JWT-shaped strings never leave the browser.

export const REDACTED = '[redacted]';

const SECRET_KEY = /^(?:(?:proxy-)?authorization|cookie|set-cookie)$/i;
const JWT = /\beyJ[\w-]*\.[\w-]+\.[\w-]*/.source;
// Header names match in any case while the JWT prefix stays `eyJ`, so the names are spelled out per letter.
const anyCase = (word: string): string => word.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`);
const HEADER_NAME = `(?:${anyCase('proxy-')})?${anyCase('authorization')}|${anyCase('set-cookie')}|${anyCase('cookie')}`;
// `Authorization: Bearer x`, `"cookie":"a=b"`, `{\"cookie\":\"a=b\"}` — header values embedded in
// bodies, messages and stacks, including JSON that was escaped into a string. A value that is already
// the marker is kept with the text after it, so redacting a redacted string changes nothing.
const HEADER_VALUE =
  /(\\?["']?\s*[:=]\s*)(?:\\?"(?:[^"\\]|\\(?!"))*\\?"|'[^']*'|\[redacted\]|[^\r\n"'\\]*)/.source;
// One leftmost-first pass: a header value is matched as written, before a JWT inside it becomes a
// marker, so `Cookie: <jwt>; session=x` loses its whole value and only a pre-existing marker is kept.
const SECRET = new RegExp(`(${JWT})|\\b(${HEADER_NAME})${HEADER_VALUE}`, 'g');
const FORM_FIELD = new Set(['input', 'textarea', 'select']);
// Attribute values are skipped as quoted chunks so a `>` inside one does not end the tag early.
const VALUE_ATTR =
  /(<(?:input|select|option)\b(?:[^>"']|"[^"]*"|'[^']*')*?\svalue\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
// `$` covers outerHTML trimmed for the 50 KB limit before the closing tag.
const TEXTAREA_BODY = /(<textarea\b[^>]*>)[\s\S]*?(<\/textarea>|$)/gi;

function redactString(s: string): string {
  return s.replace(SECRET, (_m, jwt: string | undefined, name: string, sep: string) =>
    jwt ? REDACTED : `${name}${sep}${REDACTED}`,
  );
}

function redactDeep(value: unknown): unknown {
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, SECRET_KEY.test(k) ? REDACTED : redactDeep(v)]),
    );
  }
  return value;
}

// The debug-context caps of `Code`, `Element` and `Runtime` in ./payload, kept as numbers here because
// this entry stays zod-free for the widget bundle; payload-debug-context.test.ts redacts every one at its cap.
const TITLE = 200;
const WIDGET = 40;
const APP_VERSION = 80;
const ASSET = 200;
const PATH_SEGMENT = 120;
const STORAGE_NAME = 100;

// Redaction can lengthen a string (`cookie=x` → `cookie=[redacted]`); a capped debug-context value
// that no longer fits its cap is replaced whole, so the redacted mark still parses.
function fit(value: string, cap: number): string {
  return value.length <= cap ? value : REDACTED;
}

// Callers also redact partial probes (collectors' react path sends only `element`), so each part may be absent.
function fitDebugContext(out: Partial<Payload>): void {
  const { code, element, runtime } = out;
  if (code) fitCode(code);
  if (element?.path) element.path = element.path.map((s) => fit(s, PATH_SEGMENT));
  if (runtime) fitRuntime(runtime);
}

function fitCode(code: Payload['code']): void {
  if (code.widget !== undefined) code.widget = fit(code.widget, WIDGET);
  if (code.appVersion !== undefined) code.appVersion = fit(code.appVersion, APP_VERSION);
  if (code.assets) code.assets = code.assets.map((s) => fit(s, ASSET));
}

function fitRuntime(runtime: Payload['runtime']): void {
  if (runtime.title !== undefined) runtime.title = fit(runtime.title, TITLE);
  if (runtime.storage) {
    runtime.storage = {
      local: runtime.storage.local.map((s) => fit(s, STORAGE_NAME)),
      session: runtime.storage.session.map((s) => fit(s, STORAGE_NAME)),
    };
  }
}

/** Returns a copy of the payload with secrets replaced by `[redacted]`; the input is not mutated. */
export function redact(payload: Payload): Payload {
  const out = redactDeep(payload) as Payload;
  const el = out.element;
  el.outerHTML = el.outerHTML
    .replace(VALUE_ATTR, `$1"${REDACTED}"`)
    .replace(TEXTAREA_BODY, `$1${REDACTED}$2`);
  if (FORM_FIELD.has(el.tag.toLowerCase())) {
    if ('value' in el.attrs) el.attrs.value = REDACTED;
    if (el.text) el.text = REDACTED;
  }
  fitDebugContext(out);
  return out;
}
