import { z } from 'zod';
import { FRAMEWORKS } from './frameworks';

// Additive fields within v1; anything breaking is schemaVersion 2.

export const Rect = /* @__PURE__ */ (() =>
  z
    .object({
      x: z.number().describe('Left edge in CSS pixels.'),
      y: z.number().describe('Top edge in CSS pixels.'),
      width: z.number().describe('Width in CSS pixels.'),
      height: z.number().describe('Height in CSS pixels.'),
    })
    .describe('A measured rectangle in CSS pixels.'))();
export const Offset = /* @__PURE__ */ (() =>
  z
    .object({
      x: z.number().describe('Horizontal offset in CSS pixels.'),
      y: z.number().describe('Vertical offset in CSS pixels.'),
    })
    .describe('A point in CSS pixels.'))();

export const Code = /* @__PURE__ */ (() =>
  z
    .object({
      framework: z.enum(FRAMEWORKS).describe('The framework the page was built with.'),
      chain: z
        .array(
          z
            .object({
              name: z.string().describe('Component or module name.'),
              file: z.string().optional().describe('Source file of the component, when known.'),
              line: z.number().optional().describe('Source line, when known.'),
              col: z.number().optional().describe('Source column, when known.'),
              hash: z.string().optional().describe('Content hash of the source, when known.'),
            })
            .describe('One component in the chain from the marked element up to the root.'),
        )
        .describe('Components from the marked element up to the root.'),
      buildId: z.string().optional().describe('Identifier of the build that served the page.'),
      widget: z.string().max(40).optional().describe('Widget version, at most 40 characters.'),
      appVersion: z.string().max(80).optional().describe('App version, at most 80 characters.'),
      assets: z
        .array(z.string().max(200).describe('An asset URL, at most 200 characters.'))
        .max(8)
        .optional()
        .describe('Asset URLs of the page, at most 8.'),
    })
    .describe('The code binding of the marked element.'))();

export const Element = /* @__PURE__ */ (() =>
  z
    .object({
      selectors: z
        .array(
          z
            .object({
              kind: z
                .enum(['testid', 'id', 'role', 'css', 'react'])
                .describe('The selector strategy.'),
              value: z.string().describe('The selector text.'),
            })
            .describe('One selector that finds the element.'),
        )
        .describe('Selectors that find the element, in priority order.'),
      tag: z.string().describe('The element tag name.'),
      attrs: z
        .record(
          z.string().describe('An attribute name.'),
          z.string().describe('An attribute value.'),
        )
        .describe('Attributes of the element by name; input values are never included.'),
      text: z.string().describe('The visible text of the element.'),
      outerHTML: z.string().describe('The element markup, redacted before sending.'),
      path: z
        .array(z.string().max(120).describe('One ancestor, at most 120 characters.'))
        .max(8)
        .optional()
        .describe('Ancestors of the element, at most 8.'),
    })
    .describe('The marked element.'))();

export const Visual = /* @__PURE__ */ (() =>
  z
    .object({
      rects: z
        .object({
          self: Rect.describe('The rectangle of the marked element.'),
          parent: Rect.describe('The rectangle of its parent.'),
          prev: Rect.optional().describe('The rectangle of the previous sibling.'),
          next: Rect.optional().describe('The rectangle of the next sibling.'),
          positioned: Rect.optional().describe('The rectangle of the positioned ancestor.'),
        })
        .describe('Measured rectangles around the element.'),
      styles: z
        .record(
          z.string().describe('A computed style property name.'),
          z.string().describe('A computed style value.'),
        )
        .describe('Computed styles by property name.'),
      flags: z
        .object({
          clipped: z.boolean().describe('The element is clipped by an ancestor.'),
          covered: z.boolean().describe('Another element covers it.'),
          offViewport: z.boolean().describe('It lies outside the viewport.'),
          contrast: z.number().optional().describe('Text contrast ratio, when measured.'),
        })
        .describe('Measured visibility flags.'),
      text: z
        .object({
          lines: z
            .array(Rect.describe('One text line rectangle.'))
            .describe('Rectangles of the text lines.'),
          baseline: z.number().describe('Baseline offset in CSS pixels.'),
          ascent: z.number().describe('Font ascent in CSS pixels.'),
          descent: z.number().describe('Font descent in CSS pixels.'),
        })
        .optional()
        .describe('Text metrics, when the element holds text.'),
    })
    .describe('The measured geometry and styles of the element.'))();

export const Runtime = /* @__PURE__ */ (() =>
  z
    .object({
      props: z.unknown().optional().describe('Component props, redacted before sending.'),
      state: z
        .unknown()
        .optional()
        .describe(
          'State of the owner component, redacted before sending: React useState and useReducer values in call order, a class state object, or Vue setupState and data by name.',
        ),
      store: z.unknown().optional().describe('Store slice, redacted before sending.'),
      trace: z
        .array(z.string().max(200).describe('A path such as KpiCard.props.value.'))
        .max(3)
        .optional()
        .describe(
          'Where the marked text sits in the owner component props or state, a parent, or the store, nearest first, at most 3; absent when nothing matches.',
        ),
      url: z.string().describe('The page URL.'),
      route: z.string().describe('The route of the page.'),
      flags: z
        .record(
          z.string().describe('A feature flag name.'),
          z.boolean().describe('A feature flag value.'),
        )
        .optional()
        .describe('Feature flags by name.'),
      role: z.string().optional().describe('The role of the person who marked.'),
      title: z.string().max(200).optional().describe('The page title, at most 200 characters.'),
      storage: z
        .object({
          local: z
            .array(z.string().max(100).describe('A key name, at most 100 characters.'))
            .max(50)
            .describe('Local storage key names, at most 50; never values.'),
          session: z
            .array(z.string().max(100).describe('A key name, at most 100 characters.'))
            .max(50)
            .describe('Session storage key names, at most 50; never values.'),
        })
        .optional()
        .describe('Storage key names present on the page.'),
    })
    .describe('The runtime state of the page.'))();

export const TimelineEvent = /* @__PURE__ */ (() =>
  z
    .discriminatedUnion('kind', [
      z
        .object({
          t: z.number().describe('Time of the event in milliseconds.'),
          kind: z.literal('console').describe('A console message.'),
          level: z.enum(['error', 'warn']).describe('Console level.'),
          message: z.string().describe('The message text.'),
          stack: z.string().optional().describe('The stack, when present.'),
        })
        .describe('A console error or warning.'),
      z
        .object({
          t: z.number().describe('Time of the event in milliseconds.'),
          kind: z.literal('rejection').describe('An unhandled promise rejection.'),
          message: z.string().describe('The rejection message.'),
          stack: z.string().optional().describe('The stack, when present.'),
        })
        .describe('An unhandled promise rejection.'),
      z
        .object({
          t: z.number().describe('Time of the event in milliseconds.'),
          kind: z.literal('network').describe('A network request.'),
          url: z.string().describe('The request URL.'),
          method: z.string().describe('The HTTP method.'),
          status: z.number().describe('The HTTP status code.'),
          ms: z.number().describe('Duration in milliseconds.'),
          body: z.string().optional().describe('The response body, redacted and truncated.'),
        })
        .describe('A network request and its answer.'),
      z
        .object({
          t: z.number().describe('Time of the event in milliseconds.'),
          kind: z.literal('navigation').describe('A navigation.'),
          from: z.string().describe('The route left.'),
          to: z.string().describe('The route entered.'),
        })
        .describe('A navigation between routes.'),
      z
        .object({
          t: z.number().describe('Time of the event in milliseconds.'),
          kind: z.literal('action').describe('A user action.'),
          type: z.enum(['click', 'input', 'scroll']).describe('The kind of action.'),
          selector: z.string().optional().describe('Selector of the target, when known.'),
          delta: z
            .tuple([
              z.number().describe('Horizontal scroll delta.'),
              z.number().describe('Vertical scroll delta.'),
            ])
            .optional()
            .describe('Scroll delta as horizontal and vertical.'),
        })
        .describe('A click, input or scroll.'),
    ])
    .describe('One event in the timeline before the mark.'))();
export const Timeline = /* @__PURE__ */ (() =>
  z.array(TimelineEvent).describe('Events before the mark, oldest first.'))();

export const Environment = /* @__PURE__ */ (() =>
  z
    .object({
      ua: z.string().describe('The user agent string.'),
      viewport: z
        .tuple([
          z.number().describe('Viewport width in CSS pixels.'),
          z.number().describe('Viewport height in CSS pixels.'),
        ])
        .describe('Viewport width and height in CSS pixels.'),
      dpr: z.number().describe('Device pixel ratio.'),
      locale: z.string().describe('The browser locale.'),
      tz: z.string().describe('The time zone name.'),
      colorScheme: z.enum(['light', 'dark']).describe('The preferred color scheme.'),
      reducedMotion: z.boolean().describe('The reduced-motion preference is on.'),
      connection: z.string().optional().describe('The connection type, when known.'),
    })
    .describe('The browser environment of the page.'))();

const edge = /* @__PURE__ */ (() =>
  z.enum(['left', 'right', 'top', 'bottom']).describe('An edge of an element.'))();
export const Annotation = /* @__PURE__ */ (() =>
  z
    .union([
      z
        .object({
          type: z.literal('align').describe('An alignment between two elements.'),
          edge,
          a: z.string().describe('Selector of the first element.'),
          b: z.string().describe('Selector of the second element.'),
          actual: z
            .object({
              a: z.number().describe('Measured position of the first edge.'),
              b: z.number().describe('Measured position of the second edge.'),
            })
            .describe('The measured edge positions.'),
        })
        .describe('Two elements should align on an edge.'),
      z
        .object({
          type: z.literal('gap').describe('A gap between two elements.'),
          a: z.string().describe('Selector of the first element.'),
          b: z.string().describe('Selector of the second element.'),
          expected: z.number().describe('The expected gap in CSS pixels.'),
          actual: z.number().describe('The measured gap in CSS pixels.'),
        })
        .describe('The gap between two elements differs from the expected one.'),
      z
        .object({
          type: z.literal('no-overlap').describe('Elements must not overlap.'),
          elements: z
            .array(z.string().describe('Selector of one element.'))
            .describe('Selectors of the elements that overlap.'),
        })
        .describe('Elements overlap that should not.'),
      z
        .object({
          type: z.literal('move').describe('An element should move.'),
          element: z.string().describe('Selector of the element to move.'),
          target: z.string().describe('Selector of where it should go.'),
        })
        .describe('An element should move to a target.'),
      z
        .object({
          type: z
            .enum(['arrow', 'line', 'box', 'pencil', 'label'])
            .describe('The kind of drawn mark.'),
          from: Offset.optional().describe('Where the drawing starts.'),
          to: Offset.optional().describe('Where the drawing ends.'),
          text: z.string().optional().describe('The label text, for a label.'),
        })
        .describe('A drawing on the page.'),
    ])
    .describe('A measured or drawn annotation on the page.'))();

export const Intent = /* @__PURE__ */ (() =>
  z
    .object({
      comment: z.string().describe('What the person wants changed, in their words.'),
      category: z
        .enum(['visual', 'functional', 'content', 'perf'])
        .optional()
        .describe('The kind of change.'),
      expected: z.string().optional().describe('What should happen.'),
      actual: z.string().optional().describe('What happens now.'),
      annotations: z.array(Annotation).describe('Annotations that go with the comment.'),
    })
    .describe('What the person who marked asks for.'))();

export const Repro = /* @__PURE__ */ (() =>
  z
    .object({
      steps: z
        .array(
          z
            .object({
              op: z.enum(['goto', 'click', 'wait']).describe('The step operation.'),
              target: z.string().describe('The route, selector or duration the step acts on.'),
            })
            .describe('One step of the repro.'),
        )
        .describe('Steps that reach the marked state.'),
    })
    .describe('Steps that reproduce the marked state.'))();

// id: 128-bit hex id from the upload route; masked: boxes painted over the crop; url: set only by the relay from its storage URL; the object lives in relay storage, never in the mark.
export const Screenshot = /* @__PURE__ */ (() =>
  z
    .object({
      id: z
        .string()
        .regex(/^[0-9a-f]{32}$/)
        .describe('The 128-bit hex id from the upload route, 32 lowercase hex characters.'),
      mime: z.enum(['image/webp', 'image/png']).describe('The image type.'),
      width: z.number().int().positive().describe('Width in pixels, a positive integer.'),
      height: z.number().int().positive().describe('Height in pixels, a positive integer.'),
      bytes: z.number().int().positive().describe('Size in bytes, a positive integer.'),
      masked: z
        .number()
        .int()
        .nonnegative()
        .describe('Number of boxes painted over the crop, zero or more.'),
      url: z.url().optional().describe('Set only by the relay from its storage URL.'),
    })
    .describe('A screenshot stored by reference; the bytes are never in the mark.'))();

// A file the relay stored for this mark, by reference; the bytes are never in the mark. kind: 'voice' and 'clip' are known today; url is set only by the relay.
export const MAX_MARK_ATTACHMENTS = 8;
export const MarkAttachment = /* @__PURE__ */ (() =>
  z
    .object({
      kind: z
        .string()
        .regex(/^[a-z][a-z0-9-]{0,31}$/)
        .describe('The attachment kind, such as voice or clip: lowercase, at most 32 characters.'),
      id: z
        .string()
        .regex(/^[0-9a-f]{32}$/)
        .describe('The 128-bit hex id from the upload route, 32 lowercase hex characters.'),
      mime: z
        .string()
        .regex(/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/)
        .max(100)
        .describe('The media type, at most 100 characters.'),
      bytes: z.number().int().positive().describe('Size in bytes, a positive integer.'),
      durationMs: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Duration in milliseconds, a positive integer, for audio and video.'),
      url: z.url().optional().describe('Set only by the relay from its storage URL.'),
    })
    .describe('A file the relay stored for this mark, by reference.'))();

// The platforms known today; a reader accepts a name it does not know.
export const PLATFORMS = [
  'web',
  'electron',
  'flutter',
  'rn',
  'unity',
  'godot',
  'unreal',
  'native',
  'screen',
] as const;
export const Platform = /* @__PURE__ */ (() =>
  z
    .string()
    .regex(/^[a-z][a-z0-9-]{0,31}$/)
    .describe('The platform the mark comes from: lowercase, at most 32 characters.'))();

export const Payload = /* @__PURE__ */ (() =>
  z
    .object({
      schemaVersion: z.literal(1).describe('The payload version, always 1.'),
      platform: Platform.optional().describe('The platform; absent means web.'),
      code: Code.describe('The code binding of the element.'),
      element: Element.describe('The marked element.'),
      visual: Visual.describe('Measured geometry and styles.'),
      runtime: Runtime.describe('The runtime state of the page.'),
      timeline: Timeline.describe('Events before the mark.'),
      environment: Environment.describe('The browser environment.'),
      intent: Intent.describe('What the person asks for.'),
      repro: Repro.optional().describe('Steps that reproduce the state.'),
      screenshot: Screenshot.optional().describe('A screenshot, by reference.'),
      attachments: z
        .array(MarkAttachment.describe('One attached file.'))
        .min(1)
        .max(MAX_MARK_ATTACHMENTS)
        .optional()
        .describe('Files attached to the mark, 1 to 8.'),
    })
    .describe('One mark: the element, its code binding, measurements, state and intent.'))();

export type Rect = z.infer<typeof Rect>;
export type Offset = z.infer<typeof Offset>;
export type Code = z.infer<typeof Code>;
export type Element = z.infer<typeof Element>;
export type Visual = z.infer<typeof Visual>;
export type Runtime = z.infer<typeof Runtime>;
export type TimelineEvent = z.infer<typeof TimelineEvent>;
export type Timeline = z.infer<typeof Timeline>;
export type Environment = z.infer<typeof Environment>;
export type Annotation = z.infer<typeof Annotation>;
export type Intent = z.infer<typeof Intent>;
export type Repro = z.infer<typeof Repro>;
export type Screenshot = z.infer<typeof Screenshot>;
export type MarkAttachment = z.infer<typeof MarkAttachment>;
export type Payload = z.infer<typeof Payload>;
export type Platform = z.infer<typeof Platform>;
export type KnownPlatform = (typeof PLATFORMS)[number];

/** Validates unknown input against the v1 payload schema; throws a ZodError on mismatch. */
export function parsePayload(input: unknown): Payload {
  return Payload.parse(input);
}
