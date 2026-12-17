import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Payload } from './payload';
import { redact } from './redact';

const base = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../fixtures/payloads/react-component-chain.json', import.meta.url),
    ),
    'utf8',
  ),
) as Payload;

function withTitle(title: string): Payload {
  const m = JSON.parse(JSON.stringify(base)) as Payload;
  m.runtime.title = title;
  return m;
}

const piece = fc.oneof(
  fc.constantFrom(
    'cookie="x"',
    'cookie=abc',
    'Authorization: Bearer t',
    "set-cookie='a=b'",
    'Cookie: eyJa.b.c; session=s',
    'Checkout',
    'Cart',
    '[redacted]',
  ),
  fc.stringMatching(/^[A-Za-z0-9 ]{0,12}$/),
);

describe('redaction is idempotent', () => {
  it('keeps the ordinary text of a page title when an already redacted mark is redacted again', () => {
    const once = redact(withTitle('cookie="x" Checkout'));
    expect(once.runtime.title).toBe('cookie=[redacted] Checkout');
    expect(redact(once).runtime.title).toBe('cookie=[redacted] Checkout');
  });

  it('removes the whole unquoted header value when it starts with a JWT', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2ln';
    const out = redact(withTitle(`Cookie: ${jwt}; session=secret`));
    expect(out.runtime.title).toBe('Cookie: [redacted]');
  });

  it('redacts a mark twice to the same result as once for generated titles', () => {
    fc.assert(
      fc.property(fc.array(piece, { maxLength: 6 }), (parts) => {
        const once = redact(withTitle(parts.join(' ')));
        expect(redact(once)).toEqual(once);
      }),
    );
  });
});
