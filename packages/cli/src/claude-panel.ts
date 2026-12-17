// The Passback panel for Claude Code: a mod Claude Code loads from the project's
// .claude/skills/<name>/ folder. `init` writes its three files; nothing is installed.

const PANEL_DIR = '.claude/skills/passback-panel';

export const CLAUDE_PANEL_ID = 'passback';
export const CLAUDE_PANEL_COMMANDS = ['passback', 'passback-panel'] as const;
export const CLAUDE_PANEL_PLUGIN_PATH = `${PANEL_DIR}/.claude-plugin/plugin.json`;
export const CLAUDE_PANEL_HOOKS_PATH = `${PANEL_DIR}/hooks/hooks.json`;
export const CLAUDE_PANEL_MODULE_PATH = `${PANEL_DIR}/hooks/register.tsx`;

export const CLAUDE_PANEL_PLUGIN_TEXT = `${JSON.stringify(
  {
    name: 'passback-panel',
    version: '0.1.0',
    description: 'Lists the Passback comments and their states in a pane beside the chat.',
  },
  null,
  2,
)}\n`;

export const CLAUDE_PANEL_HOOKS_TEXT = `${JSON.stringify({ modules: ['./register.tsx'] }, null, 2)}\n`;

/**
 * Plain JavaScript, so the mod embeds it as it is and a test can run the same text:
 * `mapComments(inbox, outbox)` takes `[{ name, text }]` for the inbox files and `[{ text }]` for
 * the outbox events and returns the rows, newest first, as `{ id, comment, where, state, reason }`.
 * `state` is waiting, working, fixed, question or not fixed.
 */
export const MAP_COMMENTS_SOURCE = `function unquote(v) {
  if (v.charAt(0) !== '"') return v;
  try {
    return JSON.parse(v);
  } catch (err) {
    return v;
  }
}
function parseInbox(text) {
  var lines = String(text).split('\\n');
  var fm = {};
  var i = 0;
  if (lines[0] === '---') {
    for (i = 1; i < lines.length && lines[i] !== '---'; i++) {
      var m = /^([A-Za-z]+): (.*)$/.exec(lines[i]);
      if (m) fm[m[1]] = unquote(m[2]);
    }
    i++;
  }
  var body = [];
  for (; i < lines.length; i++) {
    var l = lines[i];
    if (/^\`\`\`/.test(l) || /^Wireframe: /.test(l) || /^## Iteration /.test(l)) break;
    body.push(l.charAt(0) === '\\\\' ? l.slice(1) : l);
  }
  fm.comment = body.join('\\n').trim();
  // The relay moves a delivered outbox event into the iteration's **statuses** line, which
  // stands before the iteration's **agent** and **human** fields. Only the last iteration counts.
  fm.statuses = [];
  var open = false;
  for (; i < lines.length; i++) {
    if (/^## Iteration /.test(lines[i])) {
      open = true;
      fm.statuses = [];
    }
    else if (/^\\*\\*(agent|human)\\*\\* /.test(lines[i])) open = false;
    else if (open && lines[i].indexOf('**statuses** ') === 0) {
      try {
        var list = JSON.parse(lines[i].slice(13));
        if (Array.isArray(list)) fm.statuses = fm.statuses.concat(list);
      } catch (err) {}
    }
  }
  return fm;
}
function fromOutbox(ev) {
  if (ev.state === 'question') return 'question';
  if (ev.state === 'failed') return 'not fixed';
  if (ev.state === 'running') return 'working';
  if (ev.state === 'done') return 'fixed';
  return 'waiting';
}
function fromInbox(status) {
  if (status === 'ack') return 'working';
  if (status === 'proposed' || status === 'verified' || status === 'accepted') return 'fixed';
  return 'waiting';
}
function sameEvent(a, b) {
  return a.state === b.state && a.at === b.at && (a.message || '') === (b.message || '');
}
function mapComments(inbox, outbox) {
  var events = {};
  outbox.forEach(function (o) {
    var ev;
    try {
      ev = JSON.parse(o.text);
    } catch (err) {
      return;
    }
    if (!ev || typeof ev.markId !== 'string' || typeof ev.at !== 'string') return;
    (events[ev.markId] = events[ev.markId] || []).push(ev);
  });
  var rows = [];
  inbox.forEach(function (f) {
    var p = parseInbox(f.text);
    var id = p.id || f.name.replace(/\\.md$/, '');
    if (p.status === 'withdrawn') return;
    // The saved statuses keep the relay's append order, so the last one is the latest. An outbox
    // event the relay has not saved yet is newer than all of them; one it has saved is skipped.
    var saved = p.statuses.filter(function (st) {
      return st && typeof st.state === 'string' && typeof st.at === 'string';
    });
    var ev = saved.length > 0 ? saved[saved.length - 1] : undefined;
    var pending;
    (events[id] || []).forEach(function (o) {
      if (saved.some(function (st) { return sameEvent(st, o); })) return;
      if (!pending || o.at >= pending.at) pending = o;
    });
    if (pending) ev = pending;
    var state = ev ? fromOutbox(ev) : fromInbox(p.status);
    var where = p.file ? p.file.replace(/:(\\d+):\\d+$/, ':$1') : p.selector || p.route || '';
    var reason = ev && (ev.state === 'failed' || ev.state === 'question') ? ev.message || '' : '';
    rows.push({ id: id, comment: p.comment, where: where, state: state, reason: reason, at: p.createdAt || '' });
  });
  rows.sort(function (a, b) {
    return a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1;
  });
  return rows;
}`;

const REGISTER_HEAD = `// @ts-nocheck
// Written by \`npx passback init\`. A read-only view of .passback/inbox and .passback/outbox.
import type { Register } from 'claude-code'

const PANE = '${CLAUDE_PANEL_ID}'
const TITLE = 'Passback'
const EVERY_MS = 3000
const MAX_LINES = 400
const MAX_EVENTS = 300
const INBOX = '.passback/inbox'
const OUTBOX = '.passback/outbox'

`;

const REGISTER_TAIL = `

async function readAll($, dir, ext) {
  let entries = []
  try {
    entries = await $.fs.list(dir)
  } catch (err) {
    return []
  }
  const names = entries
    .filter(e => e.kind === 'file' && e.name.endsWith(ext))
    .map(e => e.name)
    .sort()
  const out = []
  for (const name of names) {
    try {
      out.push({ name, text: await $.fs.read(dir + '/' + name) })
    } catch (err) {
      // a file removed or half-written between the list and the read: skip it
    }
  }
  return out
}

async function load($) {
  const inbox = await readAll($, INBOX, '.md')
  const outbox = await readAll($, OUTBOX, '.json')
  return mapComments(inbox, outbox.slice(-MAX_EVENTS))
}

const COLORS = {
  waiting: 'yellow',
  working: 'cyan',
  fixed: 'green',
  question: 'magenta',
  'not fixed': 'red',
}

export const register: Register = on => {
  let timer
  let rows = null

  const open = async $ => {
    await $.ui.open({ id: PANE, title: TITLE })
    if (!timer) {
      timer = $.clock.every(EVERY_MS, async () => {
        rows = await load($)
        $.ui.invalidate('ui.render')
      })
    }
  }

  // Closing the pane stops the reads; /passback or /passback-panel starts them again.
  on('ui.close', async ($, e, next) => {
    if (e.id === PANE && timer) {
      timer.cancel()
      timer = undefined
      rows = null
    }
    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'passback-panel',
      description: 'Open the Passback pane: the comments from the page and their states',
    })
    return next(e)
  })

  on('command.run', { command: 'passback-panel' }, async $ => {
    await open($)
    return { text: 'Passback pane opened.' }
  })

  on('command.run', { command: 'passback' }, async ($, e, next) => {
    await open($)
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    if (rows === null) rows = await load($)
    const room = Math.min(MAX_LINES, Math.max(3, (e.viewport?.rows ?? 24) - 3))
    if (rows.length === 0) {
      return (
        <Box flexDirection="column">
          <Text dimColor>No comments yet.</Text>
          <Text dimColor>Open your app in the browser (the page /passback opened) and mark an element.</Text>
        </Box>
      )
    }
    // Every line of a comment and of the agent's reason is shown; rows that do not fit are left out whole.
    const shown = []
    let used = 0
    for (const row of rows) {
      const lines = row.comment.split('\\n')
      const reason = row.reason === '' ? [] : row.reason.split('\\n')
      const height = lines.length + 1 + reason.length
      if (shown.length > 0 && used + height > room) break
      used += height
      shown.push({ row, lines, reason })
    }
    return (
      <Box flexDirection="column">
        {shown.map(({ row, lines, reason }) => (
          <Box flexDirection="column">
            <Text bold>
              <Text color={COLORS[row.state]}>{row.state}</Text> {lines[0]}
            </Text>
            {lines.slice(1).map(line => (
              <Text bold>{line}</Text>
            ))}
            <Text dimColor>{row.where}</Text>
            {reason.map(line => (
              <Text dimColor>{line}</Text>
            ))}
          </Box>
        ))}
        {shown.length < rows.length && <Text dimColor>{rows.length - shown.length} more</Text>}
      </Box>
    )
  })
}
`;

export const CLAUDE_PANEL_MODULE_TEXT = `${REGISTER_HEAD}${MAP_COMMENTS_SOURCE}${REGISTER_TAIL}`;

/** The three files of the panel mod, by path. */
export const CLAUDE_PANEL_FILES: ReadonlyArray<{ path: string; text: string }> = [
  { path: CLAUDE_PANEL_PLUGIN_PATH, text: CLAUDE_PANEL_PLUGIN_TEXT },
  { path: CLAUDE_PANEL_HOOKS_PATH, text: CLAUDE_PANEL_HOOKS_TEXT },
  { path: CLAUDE_PANEL_MODULE_PATH, text: CLAUDE_PANEL_MODULE_TEXT },
];
