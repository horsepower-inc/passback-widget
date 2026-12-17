// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { announcePopup, joinPopupGroup } from './popup-group';

describe('popup group', () => {
  it('a popup registered later closes the others when it opens', () => {
    const bar = document.createElement('div');
    const help = vi.fn();
    const inbox = vi.fn();
    const leaveHelp = joinPopupGroup(bar, 'help', help);
    const leaveInbox = joinPopupGroup(bar, 'inbox', inbox);
    const later = vi.fn();
    const leaveLater = joinPopupGroup(bar, 'later', later);
    announcePopup(bar, 'later');
    expect(help).toHaveBeenCalledTimes(1);
    expect(inbox).toHaveBeenCalledTimes(1);
    expect(later).not.toHaveBeenCalled();
    announcePopup(bar, 'help');
    expect(later).toHaveBeenCalledTimes(1);
    expect(help).toHaveBeenCalledTimes(1);
    leaveLater();
    announcePopup(bar, 'inbox');
    expect(later).toHaveBeenCalledTimes(1);
    expect(help).toHaveBeenCalledTimes(2);
    leaveHelp();
    leaveInbox();
  });
});
