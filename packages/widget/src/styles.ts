import { dotRules } from './dot-styles';
import { stampRules } from './stamp';
import { DEFAULT_SCHEME, SCHEMES, TOKENS } from './tokens';

export const CLASS = {
  launcher: 'pb-launcher',
  dot: 'pb-dot',
  outline: 'pb-outline',
  hint: 'pb-hint',
  bubble: 'pb-bubble',
  input: 'pb-input',
  send: 'pb-send',
  note: 'pb-note',
  count: 'pb-count',
  bar: 'pb-bar',
  ico: 'pb-ico',
  actions: 'pb-actions',
} as const;

export const SCHEME_ATTRIBUTE = 'data-pb-scheme';

const STYLE_ATTRIBUTE = 'data-pb-styles';

function declarations(entries: Readonly<Record<string, string>>): string {
  return Object.entries(entries)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join('\n');
}

function hostRule(): string {
  return `:host {
${declarations(TOKENS)}
${declarations(SCHEMES[DEFAULT_SCHEME])}
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--pb-z);
}

:host([${SCHEME_ATTRIBUTE}="light"]) {
${declarations(SCHEMES.light)}
}`;
}

function launcherRules(): string {
  return `.${CLASS.launcher} {
  position: fixed;
  right: calc(var(--pb-space-gap) * 1.5);
  bottom: calc(var(--pb-space-gap) * 1.5);
  width: var(--pb-size-launcher);
  height: var(--pb-size-launcher);
  display: grid;
  place-items: center;
  padding: 0;
  border: thin solid var(--pb-color-border);
  border-radius: var(--pb-radius-pin);
  background: var(--pb-color-surface);
  color: var(--pb-color-text);
  font: var(--pb-font-body);
  box-shadow: var(--pb-shadow-box);
  opacity: var(--pb-opacity-idle);
  pointer-events: auto;
  cursor: pointer;
  transition: opacity var(--pb-motion-duration) var(--pb-motion-ease);
}

.${CLASS.launcher}[hidden], .${CLASS.count}[hidden] { display: none; }

.${CLASS.launcher} svg { grid-area: 1 / 1; }
.${CLASS.launcher} .pb-ball { transform: none; opacity: 1; transition: transform 800ms cubic-bezier(0.34, 1.56, 0.64, 1) 60ms, opacity 160ms ease-out 40ms; }
.${CLASS.launcher} .pb-cross { transform: rotate(-180deg) scale(0.3); opacity: 0; transition: transform 120ms ease-in, opacity 120ms ease-in; }
.${CLASS.launcher}[data-open] .pb-ball { transform: rotate(720deg) scale(0.3); opacity: 0; transition: transform 350ms cubic-bezier(0.5, 0, 0.3, 1), opacity 200ms ease-in; }
.${CLASS.launcher}[data-open] .pb-cross { transform: none; opacity: 1; transition: transform 350ms cubic-bezier(0.5, 0, 0.3, 1), opacity 220ms ease-out 40ms; }

.${CLASS.launcher}:hover, .${CLASS.launcher}:focus-visible { opacity: 1; }`;
}

function badgeRules(): string {
  return `.${CLASS.launcher}[data-corner='bottom-left'] { right: auto; left: calc(var(--pb-space-gap) * 1.5); }
.${CLASS.launcher}[data-corner='top-right'] { bottom: auto; top: calc(var(--pb-space-gap) * 1.5); }
.${CLASS.launcher}[data-corner='top-left'] {
  right: auto;
  bottom: auto;
  left: calc(var(--pb-space-gap) * 1.5);
  top: calc(var(--pb-space-gap) * 1.5);
}

.${CLASS.count} {
  position: absolute;
  top: calc(var(--pb-space-gap) * -0.75);
  right: calc(var(--pb-space-gap) * -0.75);
  min-width: calc(var(--pb-space-gap) * 2);
  height: calc(var(--pb-space-gap) * 2);
  padding: 0 calc(var(--pb-space-gap) / 2);
  border-radius: var(--pb-space-gap);
  background: var(--pb-color-main);
  color: var(--pb-color-on-main);
  font-size: 0.77em;
  font-weight: 600;
  line-height: calc(var(--pb-space-gap) * 2);
  text-align: center;
}`;
}

function outlineRule(): string {
  return `.${CLASS.outline} {
  position: absolute;
  border-radius: var(--pb-radius-control);
  outline: 2px solid var(--pb-color-accent);
  outline-offset: 2px;
}`;
}

export const FRAME_WIDTH = '4px';
// Marks the page frame, which lives outside the host; the picture leaves it out like the host.
export const FRAME_ATTRIBUTE = 'data-pb-frame';

/** The frame lives on the document root, outside the shadow tree, so its rule is inline with the host's resolved tokens. */
export function frameRule(color: string, z: string): string {
  return `position: fixed; inset: 0; box-sizing: border-box; margin: 0; padding: 0; border: ${FRAME_WIDTH} solid ${color}; pointer-events: none; z-index: ${z}; transition: none; animation: none;`;
}

function hintRule(): string {
  const shoulder = `calc(${FRAME_WIDTH} * 3)`;
  return `.${CLASS.hint} {
  position: absolute;
  left: 50%;
  top: 0;
  transform: translateX(-50%);
  max-width: calc(100% - 24px);
  box-sizing: border-box;
  padding: calc(${FRAME_WIDTH} + 4px) 14px 8px;
  border: none;
  border-radius: 0 0 var(--pb-radius-box) var(--pb-radius-box);
  background: var(--pb-color-main);
  color: var(--pb-color-on-main);
  font: var(--pb-font-body);
  font-size: var(--pb-font-small);
  white-space: nowrap;
  animation: pb-notch-in var(--pb-motion-duration) var(--pb-motion-ease);
}
.${CLASS.hint}::before,
.${CLASS.hint}::after {
  content: '';
  position: absolute;
  top: ${FRAME_WIDTH};
  width: ${shoulder};
  height: ${shoulder};
  pointer-events: none;
}
.${CLASS.hint}::before {
  right: 100%;
  background: radial-gradient(circle at 0 100%, transparent calc(${shoulder} - 0.5px), var(--pb-color-main) ${shoulder});
}
.${CLASS.hint}::after {
  left: 100%;
  background: radial-gradient(circle at 100% 100%, transparent calc(${shoulder} - 0.5px), var(--pb-color-main) ${shoulder});
}
@keyframes pb-notch-in {
  from { transform: translate(-50%, -100%); }
  to { transform: translate(-50%, 0); }
}
.${CLASS.hint}[data-draw] {
  display: flex;
  align-items: center;
  gap: var(--pb-space-gap);
}
.${CLASS.hint}[data-draw] > span {
  flex: 1 1 auto;
  min-width: 0;
  white-space: normal;
}
.${CLASS.hint}[data-draw] button[data-act='send'] {
  flex: none;
  display: inline-grid;
  place-items: center;
  height: calc(var(--pb-size-launcher) - var(--pb-space-gap));
  border: none;
  border-radius: var(--pb-size-launcher);
  background: var(--pb-color-on-main);
  color: var(--pb-color-main);
  font-size: var(--pb-font-small);
  font-weight: bold;
  cursor: pointer;
  pointer-events: auto;
}
.${CLASS.hint}[data-draw] button[data-act='send'][hidden] {
  display: none;
}
@media (max-width: 480px) {
  .${CLASS.hint} [data-long] {
    display: none;
  }
}`;
}

function bubbleRule(): string {
  return `.${CLASS.bubble} {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: var(--pb-space-gap);
  width: var(--pb-size-box);
  padding: var(--pb-space-pad);
  border-radius: var(--pb-radius-box);
  background: var(--pb-color-surface);
  color: var(--pb-color-text);
  font: var(--pb-font-body);
  box-shadow: var(--pb-shadow-box);
  pointer-events: auto;
  transition:
    opacity var(--pb-motion-duration) var(--pb-motion-ease),
    transform var(--pb-motion-duration) var(--pb-motion-ease);
}`;
}

function inputRule(): string {
  return `.${CLASS.input} {
  font: var(--pb-font-body);
  color: var(--pb-color-text);
  background: var(--pb-color-field);
  border: thin solid var(--pb-color-border);
  padding: 4px 8px;
  border-radius: var(--pb-radius-control);
  pointer-events: auto;
  transition: border-color var(--pb-motion-duration) var(--pb-motion-ease);
}`;
}

function sendRule(): string {
  return `.${CLASS.send} {
  font: var(--pb-font-body);
  color: var(--pb-color-on-main);
  background: var(--pb-color-main);
  border: none;
  border-radius: var(--pb-radius-control);
  cursor: pointer;
  pointer-events: auto;
  transition: background-color var(--pb-motion-duration) var(--pb-motion-ease);
}`;
}

function noteRule(): string {
  return `.${CLASS.note} {
  font: var(--pb-font-body);
  font-size: var(--pb-font-small);
  color: var(--pb-color-text-muted);
}`;
}

function barRules(): string {
  const { bar, ico, note, bubble, actions, send } = CLASS;
  return [
    `.${bubble} .${ico} { box-sizing: border-box; width: 28px; height: 28px; }`,
    `.${actions} { display: flex; align-items: center; gap: var(--pb-space-gap); margin-left: auto; }`,
    `.${actions} > .${ico}, .${actions} > .${send} { box-sizing: border-box; height: 28px; width: auto; padding: 0 var(--pb-space-pad); border-radius: var(--pb-radius-control); font: var(--pb-font-body); white-space: nowrap; }`,
    `.${actions} > .${send} { border: thin solid var(--pb-color-main); }`,
    `.${bar} { display: flex; flex-wrap: nowrap; align-items: center; gap: var(--pb-space-gap); }`,
    `.${bar} > .${note} { margin-right: auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`,
    `.${bar} > button { flex: none; }`,
    `.${ico} { width: 30px; height: 30px; padding: 0; display: grid; place-items: center; border: thin solid var(--pb-color-border); border-radius: var(--pb-radius-control); background: transparent; color: var(--pb-color-text); cursor: pointer; pointer-events: auto; }`,
    `.${ico}[data-wide] { width: auto; padding: 0 var(--pb-space-pad); font: var(--pb-font-body); }`,
    `.${ico}:disabled { opacity: var(--pb-opacity-idle); cursor: default; }`,
    `.${ico} svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }`,
    `.${bubble} p { margin: 0; }`,
    `.${bubble} > .${send} { box-sizing: border-box; height: 28px; align-self: flex-end; padding: 0 var(--pb-space-pad); }`,
    `.${bubble}[data-docked] { position: fixed; left: calc(var(--pb-space-gap) * 1.5); right: calc(var(--pb-space-gap) * 1.5); top: auto; bottom: calc(var(--pb-size-launcher) + var(--pb-space-gap) * 3); width: auto; max-width: none; }`,
  ].join('\n');
}

function reducedMotionRule(): string {
  return `@media (prefers-reduced-motion: reduce) {
  .${CLASS.launcher},
  .${CLASS.count},
  .${CLASS.dot},
  .${CLASS.outline},
  .${CLASS.hint},
  .${CLASS.bubble},
  .${CLASS.input},
  .${CLASS.send},
  .${CLASS.note},
  .${CLASS.bar},
  .${CLASS.ico},
  .${CLASS.launcher} svg,
  .${CLASS.launcher}[data-open] svg {
    transition: none;
    animation: none;
  }

  .${CLASS.dot}[data-state] svg,
  .${CLASS.dot}[data-state]::after {
    animation: none;
  }
}`;
}

export function styleSheet(): string {
  return (
    [
      hostRule(),
      launcherRules(),
      badgeRules(),
      dotRules(),
      outlineRule(),
      hintRule(),
      bubbleRule(),
      inputRule(),
      sendRule(),
      noteRule(),
      stampRules(),
      barRules(),
      reducedMotionRule(),
    ].join('\n\n') + '\n'
  );
}

export function installStyles(root: ShadowRoot, doc: Document = document): HTMLStyleElement {
  const existing = root.querySelector<HTMLStyleElement>(`style[${STYLE_ATTRIBUTE}]`);
  if (existing) return existing;

  const style = doc.createElement('style');
  style.setAttribute(STYLE_ATTRIBUTE, '');
  style.textContent = styleSheet();
  root.appendChild(style);
  return style;
}
