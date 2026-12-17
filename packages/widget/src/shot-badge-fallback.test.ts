// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { paintShot, type PaintCtx, type ShotMark } from './shot-paint';

function recording() {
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
  return { ctx, arcs };
}

describe('shot-badge-fallback', () => {
  it('the badge of a full-width header at the top edge is drawn inside the screenshot', () => {
    const { ctx, arcs } = recording();
    const mark: ShotMark = {
      rect: { x: 0, y: 0, width: 1000, height: 80 },
      point: { x: 50, y: 40 },
      n: 1,
      current: true,
    };
    paintShot(ctx, {
      frame: { source: document.createElement('canvas'), width: 1000, height: 500 },
      size: { width: 1000, height: 500 },
      cssWidth: 1000,
      masks: [],
      shapes: [],
      marks: [mark],
    });
    const badge = arcs.find((a) => a[2] === 8)!;
    expect(badge[0]! - 8).toBeGreaterThanOrEqual(0);
    expect(badge[0]! + 8).toBeLessThanOrEqual(1000);
    expect(badge[1]! - 8).toBeGreaterThanOrEqual(0);
    expect(badge[1]! + 8).toBeLessThanOrEqual(500);
    expect(badge[1]).toBe(90);
    expect(badge[0]).toBe(8);
  });
});
