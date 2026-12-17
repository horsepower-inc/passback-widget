import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CustomerError, CustomerErrorCode } from './customer';

describe('CustomerError with RFC 9457 members', () => {
  it('parses a refusal that carries the RFC 9457 members and returns the code', () => {
    const body = {
      type: 'about:blank',
      title: 'Forbidden',
      status: 403,
      detail: 'Not allowed',
      code: 'forbidden',
    };
    expect(CustomerError.parse(body)).toEqual({ code: 'forbidden' });
  });

  it('ignores any other member beside the code', () => {
    const parsed = CustomerError.parse({ code: 'unavailable', a: 1, b: null, c: { d: [1] } });
    expect(parsed).toEqual({ code: 'unavailable' });
  });

  it('parses every known code with extra members', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CustomerErrorCode.options),
        fc.dictionary(
          fc.string().filter((k) => k !== 'code' && k !== '__proto__'),
          fc.string(),
        ),
        (code, extra) => {
          expect(CustomerError.parse({ ...extra, code })).toEqual({ code });
        },
      ),
    );
  });

  it('still rejects an unknown, missing or non-string code with extra members', () => {
    const extra = { type: 'about:blank', title: 'T', status: 400, detail: 'D' };
    expect(CustomerError.safeParse({ ...extra, code: 'nope' }).success).toBe(false);
    expect(CustomerError.safeParse({ ...extra }).success).toBe(false);
    expect(CustomerError.safeParse({ ...extra, code: 42 }).success).toBe(false);
    expect(CustomerError.safeParse({ ...extra, code: null }).success).toBe(false);
  });
});
