import type { Offset } from '@passback/schema';
import { shapePath, SHAPE_INK, SHAPE_STROKE, type Shape } from './shot-shapes';

export const SHOT_VIEW_MAX_WIDTH = 1920;
export const SHOT_VIEW_MAX_HEIGHT = 1200;
export type Frame = { source: CanvasImageSource; width: number; height: number };
export type MaskBox = { x: number; y: number; width: number; height: number };
export type ShotPin = { element: Element; offset: Offset; n: number; current: boolean };
export type ShotMark = {
  rect: MaskBox;
  point: { x: number; y: number };
  n: number;
  current: boolean;
};
export type MarkColors = { accent: string; text: string };
export type PaintCtx = Pick<
  CanvasRenderingContext2D,
  'drawImage' | 'fillRect' | 'stroke' | 'strokeRect' | 'beginPath' | 'arc' | 'fill' | 'fillText'
> & {
  font: string;
  textAlign: unknown;
  textBaseline: unknown;
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  lineCap: unknown;
  lineJoin: unknown;
};
export type PaintInput = {
  frame: Frame;
  size: { width: number; height: number };
  cssWidth: number;
  masks: readonly MaskBox[];
  shapes: readonly Shape[];
  marks?: readonly ShotMark[];
  colors?: MarkColors;
  makePath?(d: string): Path2D;
};

export function frameScale(frame: { width: number; height: number }): number {
  return Math.min(1, SHOT_VIEW_MAX_WIDTH / frame.width, SHOT_VIEW_MAX_HEIGHT / frame.height);
}

export function marksOf(
  pins: readonly ShotPin[],
  win: Window,
  view: { top: number; height: number } = { top: 0, height: win.innerHeight },
): ShotMark[] {
  const marks: ShotMark[] = [];
  for (const { element, offset, n, current } of pins) {
    if (!element.isConnected) continue;
    const r = element.getBoundingClientRect();
    if (
      r.right <= 0 ||
      r.bottom <= view.top ||
      r.left >= win.innerWidth ||
      r.top >= view.top + view.height
    )
      continue;
    const rect = { x: r.left, y: r.top, width: r.width, height: r.height };
    marks.push({ rect, point: { x: r.left + offset.x, y: r.top + offset.y }, n, current });
  }
  return marks;
}

export function colorsOf(win: Window, host: HTMLElement): MarkColors {
  const style = win.getComputedStyle(host);
  const read = (name: string, fallback: string): string =>
    style.getPropertyValue(name).trim() || fallback;
  return {
    accent: read('--pb-color-accent', '#2f6bff'),
    text: read('--pb-color-on-main', '#ffffff'),
  };
}

export const MARK_RED = '#b91c1c';
const MARK_INK = '#ffffff';
const BADGE_R = 8;
const OUTLINE_GAP = 2;

function badgeCentre(
  rect: MaskBox,
  view: { width: number; height: number },
): { x: number; y: number } {
  const d = OUTLINE_GAP + BADGE_R;
  const left = rect.x - d;
  const right = rect.x + rect.width + d;
  const top = rect.y - d;
  const bottom = rect.y + rect.height + d;
  const fits = (x: number, y: number): boolean =>
    x - BADGE_R >= 0 && y - BADGE_R >= 0 && x + BADGE_R <= view.width && y + BADGE_R <= view.height;
  const corners = [
    { x: left, y: top },
    { x: right, y: top },
    { x: left, y: bottom },
    { x: right, y: bottom },
  ];
  const exact = corners.find((c) => fits(c.x, c.y));
  if (exact) return exact;
  const clamp = (v: number, size: number): number =>
    Math.max(BADGE_R, Math.min(v, Math.max(BADGE_R, size - BADGE_R)));
  const inside = corners.map((c) => ({
    x: clamp(c.x, view.width),
    y: clamp(c.y, view.height),
  }));
  const free = (c: { x: number; y: number }): boolean =>
    c.x < rect.x - BADGE_R ||
    c.x > rect.x + rect.width + BADGE_R ||
    c.y < rect.y - BADGE_R ||
    c.y >= rect.y + rect.height + BADGE_R;
  return inside.find(free) ?? inside[0]!;
}

function paintMarks(
  ctx: PaintCtx,
  marks: readonly ShotMark[],
  px: number,
  view: { width: number; height: number },
): void {
  for (const { rect, point, n, current } of marks) {
    ctx.strokeStyle = MARK_RED;
    ctx.lineWidth = (current ? 2 : 1) * px;
    ctx.strokeRect(
      (rect.x - OUTLINE_GAP) * px,
      (rect.y - OUTLINE_GAP) * px,
      (rect.width + 2 * OUTLINE_GAP) * px,
      (rect.height + 2 * OUTLINE_GAP) * px,
    );
    ctx.lineWidth = 1.5 * px;
    ctx.beginPath();
    ctx.arc(point.x * px, point.y * px, 5 * px, 0, Math.PI * 2);
    ctx.stroke();
    const c = badgeCentre(rect, view);
    ctx.fillStyle = MARK_RED;
    ctx.beginPath();
    ctx.arc(c.x * px, c.y * px, BADGE_R * px, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = MARK_INK;
    ctx.font = `bold ${11 * px}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), c.x * px, c.y * px);
  }
}

export function paintShot(ctx: PaintCtx, input: PaintInput): void {
  const { frame, size, cssWidth, masks, shapes, marks, makePath = (d) => new Path2D(d) } = input;
  ctx.drawImage(frame.source, 0, 0, frame.width, frame.height, 0, 0, size.width, size.height);
  const px = size.width / cssWidth;
  ctx.fillStyle = '#000';
  for (const { x, y, width, height } of masks) {
    ctx.fillRect(
      Math.floor(x * px),
      Math.floor(y * px),
      Math.ceil(width * px),
      Math.ceil(height * px),
    );
  }
  ctx.strokeStyle = SHAPE_INK;
  ctx.lineWidth = SHAPE_STROKE * px;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const shape of shapes) ctx.stroke(makePath(shapePath(shape, px)));
  if (marks?.length) paintMarks(ctx, marks, px, { width: cssWidth, height: size.height / px });
}
