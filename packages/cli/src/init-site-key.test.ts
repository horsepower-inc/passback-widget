import { describe, expect, it } from 'vitest';
import { keyedSite } from './init-site-key';

function capture() {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { out: (l: string) => out.push(l), err: (l: string) => err.push(l) } };
}

describe('keyedSite', () => {
  it('uses the default API when PASSBACK_API_URL is not set', async () => {
    const { io } = capture();
    expect(await keyedSite('pb_abc', {}, io)).toEqual({
      siteKey: 'pb_abc',
      endpoint: 'https://api.passback.dev',
    });
  });

  it('takes the endpoint from PASSBACK_API_URL when it is set', async () => {
    const { io } = capture();
    const site = await keyedSite('pb_abc', { PASSBACK_API_URL: 'https://api.example.test' }, io);
    expect(site?.endpoint).toBe('https://api.example.test');
  });

  it('keeps the site key as given and says no login is needed', async () => {
    const { io, out, err } = capture();
    const site = await keyedSite('Pb-Key_9', {}, io);
    expect(site?.siteKey).toBe('Pb-Key_9');
    expect(out).toEqual([
      'Using site key Pb-Key_9 with endpoint https://api.passback.dev (no login needed).',
    ]);
    expect(err).toEqual([]);
  });

  it('refuses a key with characters outside letters, digits, underscore and dash', async () => {
    for (const key of ['', 'a b', 'a/b', 'k.ey', 'x'.repeat(129)]) {
      const { io, out, err } = capture();
      expect(await keyedSite(key, {}, io)).toBeUndefined();
      expect(out).toEqual([]);
      expect(err).toEqual([
        'passback: the site key may hold only letters, digits, underscore and dash.',
      ]);
    }
  });

  it('in a terminal init asks for the relay address and Enter keeps production', async () => {
    const { io, err } = capture();
    const questions: string[] = [];
    const answers = ['not a url', 'ftp://x.example.test', '', ''];
    const ask = async (q: string) => {
      questions.push(q);
      return answers.shift() ?? '';
    };
    const site = await keyedSite('pb_abc', {}, io, { ask });
    expect(site?.endpoint).toBe('https://api.passback.dev');
    expect(questions[0]).toBe('Relay address [https://api.passback.dev]: ');
    expect(questions).toHaveLength(3);
    expect(err).toHaveLength(2);

    const typed = await keyedSite('pb_abc', {}, capture().io, {
      ask: async () => 'https://relay.example.test/',
    });
    expect(typed?.endpoint).toBe('https://relay.example.test');
  });

  it('without a terminal init never asks', async () => {
    const ask = async (): Promise<string> => {
      throw new Error('asked');
    };
    expect((await keyedSite('pb_abc', {}, capture().io))?.endpoint).toBe(
      'https://api.passback.dev',
    );
    // --api and PASSBACK_API_URL also skip the question, in that order.
    const both = await keyedSite(
      'pb_abc',
      { PASSBACK_API_URL: 'https://env.example.test' },
      capture().io,
      {
        api: 'https://flag.example.test',
        ask,
      },
    );
    expect(both?.endpoint).toBe('https://flag.example.test');
    const env = await keyedSite(
      'pb_abc',
      { PASSBACK_API_URL: 'https://env.example.test' },
      capture().io,
      {
        ask,
      },
    );
    expect(env?.endpoint).toBe('https://env.example.test');
  });

  it('an unknown key stops init before any write and names --api', async () => {
    const { io, out, err } = capture();
    const urls: string[] = [];
    const fetchFn = (async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify({ known: false }), { status: 404 });
    }) as unknown as typeof fetch;
    const site = await keyedSite('pb_abc', {}, io, { fetch: fetchFn });
    expect(site).toBeUndefined();
    expect(urls).toEqual(['https://api.passback.dev/v1/sites/pb_abc/known']);
    expect(out).toEqual([]);
    expect(err).toEqual([
      'pb_abc is not a site on https://api.passback.dev. If it is a staging site, run with --api <the staging relay address>.',
    ]);
  });

  it('a relay that cannot be reached lets init go on with a warning', async () => {
    const answers: Array<() => Promise<Response>> = [
      () => Promise.reject(new Error('offline')),
      () => Promise.resolve(new Response('nope', { status: 404 })),
      () => Promise.resolve(new Response('', { status: 500 })),
    ];
    for (const answer of answers) {
      const { io, err } = capture();
      const site = await keyedSite('pb_abc', {}, io, { fetch: answer as unknown as typeof fetch });
      expect(site?.siteKey).toBe('pb_abc');
      expect(err).toHaveLength(1);
      expect(err[0]).toContain('could not check');
    }
    const { io, err } = capture();
    const ok = (async () =>
      new Response('{"known":true}', { status: 200 })) as unknown as typeof fetch;
    expect((await keyedSite('pb_abc', {}, io, { fetch: ok }))?.siteKey).toBe('pb_abc');
    expect(err).toEqual([]);
  });
});
