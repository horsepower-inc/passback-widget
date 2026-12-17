import { describe, expect, it } from 'vitest';
import { MAP_COMMENTS_SOURCE } from './claude-panel';
import { planInit } from './init-plan';

type Row = { id: string; comment: string; where: string; state: string; reason: string };
type Mapper = (inbox: { name: string; text: string }[], outbox: { text: string }[]) => Row[];

const mapComments = new Function(`${MAP_COMMENTS_SOURCE}\nreturn mapComments;`)() as Mapper;

function inboxFile(id: string, status: string, createdAt: string, comment: string): string {
  return [
    '---',
    `id: "${id}"`,
    'schemaVersion: 1',
    `status: ${JSON.stringify(status)}`,
    'route: "/"',
    'selector: "#a"',
    'file: "src/App.tsx:14:7"',
    `createdAt: ${JSON.stringify(createdAt)}`,
    '---',
    '',
    comment,
    '',
    '```json annotations',
    '[]',
    '```',
    '',
    '## Iteration 1',
  ].join('\n');
}

const event = (markId: string, state: string, at: string, message?: string): { text: string } => ({
  text: JSON.stringify({ v: 1, markId, state, at, ...(message ? { message } : {}) }),
});

describe('claude panel', () => {
  it('init writes the Passback panel mod into .claude/skills/passback-panel for Claude Code', () => {
    const { writes } = planInit({ packageJson: {}, agents: ['claude'] });
    const at = (suffix: string): string =>
      writes.find((w) => w.path === `.claude/skills/passback-panel/${suffix}`)!.text;
    const plugin = JSON.parse(at('.claude-plugin/plugin.json')) as Record<string, string>;
    expect(plugin.name).toBe('passback-panel');
    expect(JSON.parse(at('hooks/hooks.json'))).toEqual({ modules: ['./register.tsx'] });
    const mod = at('hooks/register.tsx');
    expect(mod).toContain("const PANE = 'passback'");
    expect(mod).toContain("{ command: 'passback' }");
    expect(mod).toContain("{ command: 'passback-panel' }");
    expect(mod).toContain("component: 'Pane', requestId: PANE");
    expect(mod).toContain("'.passback/inbox'");
    expect(mod).toContain("'.passback/outbox'");
    expect(mod).toContain('return next(e)');
    expect(mod).toContain("on('ui.close'");
    const codex = planInit({ packageJson: {}, agents: ['codex'] });
    expect(codex.writes.some((w) => w.path.includes('passback-panel'))).toBe(false);
  });

  it('the panel maps inbox and outbox records to waiting, working, fixed, question and not fixed', () => {
    const inbox = [
      ['A1', 'new', '2026-11-01T10:00:00Z', 'first'],
      ['A2', 'ack', '2026-11-01T11:00:00Z', 'second'],
      ['A3', 'proposed', '2026-11-01T12:00:00Z', 'third'],
      ['A4', 'ack', '2026-11-01T13:00:00Z', 'fourth'],
      ['A5', 'ack', '2026-11-01T14:00:00Z', 'fifth'],
      ['A6', 'withdrawn', '2026-11-01T15:00:00Z', 'gone'],
    ].map(([id, status, at, text]) => ({
      name: `${id}.md`,
      text: inboxFile(id!, status!, at!, text!),
    }));
    const outbox = [
      event('A2', 'queued', '2026-11-01T11:01:00Z'),
      event('A2', 'running', '2026-11-01T11:02:00Z'),
      event('A4', 'question', '2026-11-01T13:01:00Z', 'Which button?'),
      event('A5', 'failed', '2026-11-01T14:01:00Z', 'no such element'),
      { text: 'not json' },
    ];
    const rows = mapComments(inbox, outbox);
    expect(rows.map((r) => [r.id, r.state])).toEqual([
      ['A5', 'not fixed'],
      ['A4', 'question'],
      ['A3', 'fixed'],
      ['A2', 'working'],
      ['A1', 'waiting'],
    ]);
    expect(rows[0]).toMatchObject({ reason: 'no such element', where: 'src/App.tsx:14' });
    expect(rows[1]!.reason).toBe('Which button?');
    expect(rows[4]!.comment).toBe('first');
    expect(mapComments([], [])).toEqual([]);

    // The relay moved the delivered events into the last iteration's statuses and deleted the
    // outbox files: the state and the agent's message still come through, and the whole
    // multiline comment is kept.
    const saved = (
      id: string,
      at: string,
      statuses: unknown[],
    ): { name: string; text: string } => ({
      name: `${id}.md`,
      text: `${inboxFile(id, 'ack', at, 'make it red\nand bigger')}\n\n**statuses** ${JSON.stringify(statuses)}\n\n**agent** ${at} tried\n`,
    });
    const moved = mapComments(
      [
        saved('B1', '2026-11-02T10:00:00Z', [
          { state: 'running', at: '2026-11-02T10:01:00Z' },
          {
            state: 'question',
            message: 'Which one?\nThe header or the footer?',
            at: '2026-11-02T10:02:00Z',
          },
        ]),
        saved('B2', '2026-11-02T11:00:00Z', [
          { state: 'failed', message: 'no such element', at: '2026-11-02T11:01:00Z' },
        ]),
      ],
      [],
    );
    expect(moved.map((r) => [r.id, r.state, r.reason, r.comment])).toEqual([
      ['B2', 'not fixed', 'no such element', 'make it red\nand bigger'],
      ['B1', 'question', 'Which one?\nThe header or the footer?', 'make it red\nand bigger'],
    ]);

    // The statuses keep append order and their times need not increase: the last one appended
    // wins, and an outbox event the relay already saved does not override a later saved status.
    const ordered = mapComments(
      [
        saved('C1', '2026-11-03T10:00:00Z', [
          { state: 'running', at: '2026-11-03T10:05:00Z' },
          { state: 'question', message: 'Which one?', at: '2026-11-03T10:05:00Z' },
        ]),
        saved('C2', '2026-11-03T11:00:00Z', [
          { state: 'running', at: '2026-11-03T11:05:00Z' },
          { state: 'failed', message: 'clock skew', at: '2026-11-03T11:04:00Z' },
        ]),
        saved('C3', '2026-11-03T12:00:00Z', [{ state: 'running', at: '2026-11-03T12:05:00Z' }]),
      ],
      [
        event('C2', 'running', '2026-11-03T11:05:00Z'),
        event('C3', 'running', '2026-11-03T12:05:00Z'),
        event('C3', 'done', '2026-11-03T12:04:00Z'),
      ],
    );
    expect(ordered.map((r) => [r.id, r.state, r.reason])).toEqual([
      ['C3', 'fixed', ''],
      ['C2', 'not fixed', 'clock skew'],
      ['C1', 'question', 'Which one?'],
    ]);
  });
});
