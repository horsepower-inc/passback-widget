import { describe, expect, it } from 'vitest';
import { inboxViewRules } from './inbox-view-styles';

const css = inboxViewRules();
// Every declaration block whose selector list names the class, in source order.
const blocks = (cls: string): string[] =>
  [...css.matchAll(/(?:^|\n)([^{}\n][^{}]*)\{([^}]*)\}/g)]
    .filter((m) => m[1]!.split(',').some((s) => s.trim() === cls))
    .map((m) => m[2]!);

describe('inbox task view styles', () => {
  it('B1 the task note sits under the answer actions and the Send button has no left margin', () => {
    const note = blocks('.pb-it-note').join('\n');
    expect(note).toMatch(/flex:\s*1 1 auto\s*;/);
    expect(note).toMatch(/min-width:\s*0\s*;/);
    const send = blocks('.pb-it-send').join('\n');
    expect(send).not.toMatch(/margin-left:\s*auto/);
    expect(send).toMatch(/margin-left:\s*0\s*;/);
  });

  it('B1 the back button of the task head has no horizontal padding', () => {
    const back = blocks('.pb-it-back');
    expect(back.length).toBeGreaterThan(0);
    expect(back.join('\n')).toMatch(/padding:\s*0\s*;/);
    expect(back.join('\n')).not.toMatch(/padding:\s*0 10px/);
  });
});
