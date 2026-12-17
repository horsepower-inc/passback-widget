import { describe, expect, it } from 'vitest';
import { injectSource } from './inject';

const run = (code: string): string => injectSource(code, 'src/App.tsx')?.code ?? '';

describe('hook names', () => {
  it('the useState and useReducer names of a component are recorded in call order', () => {
    const out = run(`import { useState, useReducer, useRef } from 'react';
export function Panel() {
  const [sessions, setSessions] = useState([]);
  const ref = useRef(null);
  const [state, dispatch] = useReducer(r, 0);
  const x = useState(1);
  return <div />;
}
const Card = () => {
  const [open] = useState(false);
  return <div />;
};
`);
    expect(out).toContain('Panel.__passbackHookNames = ["sessions","state",null];');
    expect(out).toContain('Card.__passbackHookNames = ["open"];');
  });

  it('names reach anonymous default exports, memo and forwardRef components, and aliased hooks', () => {
    const declared = run(`export default function () {
  const [open] = useState(false);
  return <div />;
}
`);
    expect(declared).toContain('export default function __passbackDefault () {');
    expect(declared).toContain(
      "Object.defineProperty(__passbackDefault, 'name', { value: 'default' });",
    );
    expect(declared).toContain('__passbackDefault.__passbackHookNames = ["open"];');

    const arrow = run(`export default () => {
  const [open] = useState(false);
  return <div />;
}
`);
    expect(arrow).toContain('const __passbackDefault = () => {');
    expect(arrow).toContain('__passbackDefault.__passbackHookNames = ["open"];');
    expect(arrow).toContain('export default __passbackDefault;');

    const wrapped = run(`import React, { memo, forwardRef, useState as useReactState } from 'react';
export const Panel = memo(function Panel() {
  const [sessions] = useReactState([]);
  return <div />;
});
const Field = React.forwardRef((props, ref) => {
  const [value] = React.useState('');
  return <input ref={ref} />;
});
const Both = memo(forwardRef(function Both(props, ref) {
  const [on] = useReactState(false);
  return <div ref={ref} />;
}));
export default memo(() => {
  const [count] = useReactState(0);
  return <div />;
});
`);
    expect(wrapped).toContain('Panel.type.__passbackHookNames = ["sessions"];');
    expect(wrapped).toContain('Field.render.__passbackHookNames = ["value"];');
    expect(wrapped).toContain('Both.type.render.__passbackHookNames = ["on"];');
    expect(wrapped).toContain('__passbackDefault.type.__passbackHookNames = ["count"];');
    expect(wrapped).not.toContain("Object.defineProperty(__passbackDefault, 'name'");
  });

  it('a hook in a condition records no names for that component', () => {
    const out = run(`function A({ on }) {
  if (on) { const [a] = useState(1); }
  return <div />;
}
function B({ n }) {
  for (let i = 0; i < n; i++) useState(i);
  return <div />;
}
function C() {
  const [a] = useState(1);
  const v = useCustom();
  return <div />;
}
function E({ hidden }) {
  if (hidden) return null;
  const [a] = useState(1);
  return <div />;
}
function D() {
  const [a] = useState(1);
  return <div />;
}
`);
    expect(out).not.toContain('A.__passbackHookNames');
    expect(out).not.toContain('B.__passbackHookNames');
    expect(out).not.toContain('C.__passbackHookNames');
    expect(out).not.toContain('E.__passbackHookNames');
    expect(out).toContain('D.__passbackHookNames = ["a"];');
  });
});
