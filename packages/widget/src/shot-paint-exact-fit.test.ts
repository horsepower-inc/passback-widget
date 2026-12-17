// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { paintShot, type PaintCtx, type ShotMark } from './shot-paint';

function badgeFor(viewHeight: number): number[] {
  const arcs: number[][] = [];
  const noop = () => undefined;
  const ctx: PaintCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: '',
    lineJoin: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    drawImage: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    arc: (x: number, y: number, radius: number) => void arcs.push([x, y, radius]),
    fill: noop,
    fillText: noop,
    stroke: noop,
  };
  const mark: ShotMark = {
    rect: { x: 0, y: 0, width: 1000, height: 80 },
    point: { x: 50, y: 40 },
    n: 1,
    current: true,
  };
  paintShot(ctx, {
    frame: { source: document.createElement('canvas'), width: 1000, height: viewHeight },
    size: { width: 1000, height: viewHeight },
    cssWidth: 1000,
    masks: [],
    shapes: [],
    marks: [mark],
  });
  return arcs.find((a) => a[2] === 8)!;
}

describe('shot-paint-exact-fit', () => {
  it('a badge that exactly fits below a top header is drawn below it', () => {
    const badge = badgeFor(96);
    expect(badge[1]! - 8).toBeGreaterThanOrEqual(80);
    expect(badge[1]! + 8).toBeLessThanOrEqual(96);
  });

  it('a smaller space still puts the badge over the header', () => {
    const badge = badgeFor(95);
    expect(badge[1]! - 8).toBeLessThan(80);
  });
});
