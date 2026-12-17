import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  AccessTokenList,
  AccessTokenView,
  DeviceAccessToken,
  DeviceApprovalLookup,
  DeviceDecisionRequest,
  DeviceLoginStartRequest,
  DeviceLoginStarted,
  DeviceTokenRequest,
  LogoutAnswer,
  UpdateMyDataAnswer,
} from './index';
import { jsonSchemaOf } from './json-schema';

const NAMES = [
  'LogoutAnswer',
  'UpdateMyDataAnswer',
  'DeviceLoginStartRequest',
  'DeviceLoginStarted',
  'DeviceTokenRequest',
  'DeviceAccessToken',
  'DeviceApprovalLookup',
  'DeviceDecisionRequest',
  'AccessTokenView',
  'AccessTokenList',
];

function undescribed(node: unknown, path: string): string[] {
  if (node === null || typeof node !== 'object') return [];
  const n = node as Record<string, unknown>;
  const out: string[] = [];
  if (typeof n.description !== 'string' || !n.description.trim()) out.push(path);
  const props = (n.properties ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(props)) out.push(...undescribed(v, `${path}.${k}`));
  if (n.items) out.push(...undescribed(n.items, `${path}[]`));
  return out;
}

const token = {
  id: 'tok_1',
  name: 'laptop',
  createdAt: '2026-12-01T10:00:00.000Z',
  lastUsedAt: null,
  current: true,
};

describe('account answers', () => {
  it('accepts the logout, personal data, device and token answers', () => {
    const logout = { redirect: 'https://idp.example/logout' };
    expect(LogoutAnswer.parse(logout)).toEqual(logout);
    const me = { user: { id: 'u1', email: 'a@example.com', name: 'Ada' } };
    expect(UpdateMyDataAnswer.parse(me)).toEqual(me);
    const noName = { user: { id: 'u1', email: 'a@example.com' } };
    expect(UpdateMyDataAnswer.parse(noName)).toEqual(noName);
    expect(DeviceLoginStartRequest.parse({ name: '  laptop ' })).toEqual({ name: 'laptop' });
    const started = {
      deviceCode: 'pbd_abc',
      userCode: 'BCDF-GHJK',
      verificationUri: 'https://dash.example/?cli=1',
      expiresIn: 600,
      interval: 5,
    };
    expect(DeviceLoginStarted.parse(started)).toEqual(started);
    expect(DeviceTokenRequest.parse({ deviceCode: 'pbd_abc' })).toEqual({ deviceCode: 'pbd_abc' });
    expect(DeviceAccessToken.parse({ accessToken: 'pbt_x' })).toEqual({ accessToken: 'pbt_x' });
    const lookup = { userCode: 'BCDF-GHJK', name: 'laptop', expiresAt: '2026-12-01T10:10:00.000Z' };
    expect(DeviceApprovalLookup.parse(lookup)).toEqual(lookup);
    expect(DeviceDecisionRequest.parse({ userCode: 'bcdf ghjk' })).toEqual({
      userCode: 'bcdf ghjk',
    });
    expect(AccessTokenView.parse(token)).toEqual(token);
    expect(AccessTokenList.parse([token, { ...token, lastUsedAt: token.createdAt }])).toHaveLength(
      2,
    );
    expect(AccessTokenList.parse([])).toEqual([]);
  });

  it('reads a device user code the way the controller does', () => {
    for (const userCode of ['bcdf ghjk', 'BC-DF--GH - JK', ' b c d f-g h j k ', 'BCDFGHJK']) {
      expect(DeviceDecisionRequest.safeParse({ userCode }).success).toBe(true);
    }
    // Vowels, digits, wrong length, empty.
    for (const userCode of ['BCDA-GHJK', 'BCDF-GHJ1', 'BCDF-GHJ', 'BCDF-GHJKL', ' - ', '']) {
      expect(DeviceDecisionRequest.safeParse({ userCode }).success).toBe(false);
    }
  });

  it('trims the device name before its length limits', () => {
    expect(DeviceLoginStartRequest.safeParse({ name: '   ' }).success).toBe(false);
    const padded = `  ${'x'.repeat(80)}  `;
    expect(DeviceLoginStartRequest.parse({ name: padded })).toEqual({ name: 'x'.repeat(80) });
    expect(DeviceLoginStartRequest.safeParse({ name: `${'x'.repeat(81)} ` }).success).toBe(false);
    const json = jsonSchemaOf('DeviceLoginStartRequest', 'input') as {
      properties: { name: Record<string, unknown> };
    };
    // The published schema cannot trim before the length, so it must not state a length that
    // would refuse a padded name; the description says it in words.
    expect(json.properties.name.minLength).toBeUndefined();
    expect(json.properties.name.maxLength).toBeUndefined();
    expect(String(json.properties.name.description)).toContain('before the length is checked');
  });

  it('describes every schema and property of the account answers', () => {
    for (const name of NAMES) {
      const direction = /Request$/.test(name) ? 'input' : 'output';
      expect(undescribed(jsonSchemaOf(name, direction), name)).toEqual([]);
    }
  });

  it('refuses an account answer with a missing or mistyped member', () => {
    expect(LogoutAnswer.safeParse({}).success).toBe(false);
    expect(LogoutAnswer.safeParse({ redirect: 1 }).success).toBe(false);
    expect(UpdateMyDataAnswer.safeParse({ user: { id: 'u1' } }).success).toBe(false);
    expect(
      UpdateMyDataAnswer.safeParse({ user: { id: 'u1', email: 'a@b.c', name: 3 } }).success,
    ).toBe(false);
    expect(DeviceLoginStartRequest.safeParse({ name: '' }).success).toBe(false);
    expect(DeviceLoginStartRequest.safeParse({ name: 'x'.repeat(81) }).success).toBe(false);
    expect(DeviceLoginStarted.safeParse({ deviceCode: 'a', userCode: 'b' }).success).toBe(false);
    expect(
      DeviceLoginStarted.safeParse({
        deviceCode: 'a',
        userCode: 'b',
        verificationUri: 'c',
        expiresIn: '600',
        interval: 5,
      }).success,
    ).toBe(false);
    expect(DeviceTokenRequest.safeParse({ deviceCode: '' }).success).toBe(false);
    expect(DeviceAccessToken.safeParse({}).success).toBe(false);
    expect(DeviceApprovalLookup.safeParse({ userCode: 'a', name: 'b' }).success).toBe(false);
    expect(DeviceDecisionRequest.safeParse({ userCode: 5 }).success).toBe(false);
    expect(AccessTokenView.safeParse({ ...token, current: 'yes' }).success).toBe(false);
    expect(AccessTokenView.safeParse({ ...token, lastUsedAt: undefined }).success).toBe(false);
    expect(AccessTokenList.safeParse({}).success).toBe(false);
  });
});

describe('account answers properties', () => {
  it('keeps every generated access token list valid against its schema', () => {
    const view = fc.record({
      id: fc.string({ minLength: 1 }),
      name: fc.string({ minLength: 1, maxLength: 80 }),
      createdAt: fc.date({ noInvalidDate: true }).map((d) => d.toISOString()),
      lastUsedAt: fc.option(
        fc.date({ noInvalidDate: true }).map((d) => d.toISOString()),
        { nil: null },
      ),
      current: fc.boolean(),
    });
    fc.assert(
      fc.property(fc.array(view, { maxLength: 20 }), (list) => {
        expect(AccessTokenList.parse(list)).toEqual(list);
      }),
    );
  });
});
