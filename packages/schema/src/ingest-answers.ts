import { z } from 'zod';

// Each schema is a pure IIFE so a bundle that imports another export (packages/cli) drops it.
// screenshot policy answer, mark POST answers; the voice and upload answers
// follow the controller tests under apps/api/src/screenshots and apps/api/src/voice.

export const ScreenshotPolicyAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      screenshots: z.boolean().describe('Whether the site accepts screenshots with a mark.'),
      drawings: z.boolean().describe('Whether the site accepts drawn annotations on a screenshot.'),
      maxBytes: z
        .number()
        .int()
        .min(0)
        .describe(
          'The largest JSON request body, in bytes, the relay accepts (its server body limit, not the size of a picture); 0 or more.',
        ),
      gzip: z
        .literal(true)
        .describe(
          'Always true: the relay understands a gzipped mark POST; a plain JSON body is accepted too.',
        ),
    })
    .describe('The screenshot policy of a site: what the widget may upload and how large.'))();

export const ScreenshotUploadAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      id: z.string().min(1).describe('The id the stored screenshot is known by; not empty.'),
      mime: z.string().min(1).describe('The media type of the stored screenshot; not empty.'),
      bytes: z.number().int().min(0).describe('The stored size of the screenshot in bytes.'),
    })
    .describe('The answer to a screenshot upload: the stored screenshot id, type and size.'))();

export const VoiceAvailabilityAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      voice: z.boolean().describe('Whether voice transcription is available for the site.'),
    })
    .describe('Whether voice input is available for the site.'))();

export const VoiceTranscriptionAnswer = /* @__PURE__ */ (() =>
  z
    .object({ text: z.string().describe('The transcribed words of the recording; may be empty.') })
    .describe('The answer to a voice transcription: the transcribed text.'))();

export const IngestError = /* @__PURE__ */ (() =>
  z
    .object({
      code: z.string().min(1).describe('A short machine-readable error code; not empty.'),
      message: z.string().describe('A plain-words explanation of the error for a person.'),
    })
    .describe('An error carried inside an ingest answer: a code and a message.'))();

// 202 filed (ref, batchId), 202 review (batchId, comment ids, nothing trimmed), 202 lab
// (batchId and the lab payload), 200 duplicate, 207 partial (ok: false, ref, batchId, filed,
// total, error), 422 refusal (ok: false, error).
// A body that matches no variant is refused; the first matching variant is the parsed shape.
export const IngestAck = /* @__PURE__ */ (() => {
  const base = {
    v: z.literal(1).describe('The answer version; always 1.'),
    accepted: z.array(z.string()).describe('The ids of the marks or comments the relay accepted.'),
    trimmed: z
      .array(z.string())
      .describe('The ids of the marks the relay cut from the batch; empty when nothing was cut.'),
  };
  const count = z.number().int().min(0);
  const rendering = z.looseObject({
    issues: z.array(z.unknown()).describe('The issue renderings of the batch for one tracker.'),
    comments: z.array(z.unknown()).describe('The comment renderings of the batch for one tracker.'),
    payloads: z
      .array(z.unknown())
      .describe('The raw payloads the relay would send to the tracker.'),
  });
  return z
    .union([
      z.object({
        ...base,
        ok: z.literal(true).describe('True: the batch was filed.'),
        ref: z.string().describe('The tracker reference of the filed issue.'),
        batchId: z.string().describe('The id of the batch the relay recorded.'),
      }),
      // The review answer (review batch): accepted holds the tracker comment
      // ids, trimmed is always empty, and nothing else is sent.
      z.strictObject({
        ...base,
        ok: z.literal(true).describe('True: the review comments were filed.'),
        batchId: z.string().describe('The id of the review batch the relay recorded.'),
        trimmed: z
          .array(z.string())
          .max(0)
          .describe('Always empty: a review batch is never trimmed.'),
      }),
      // The lab answer: batchId and the lab payload the relay returns, kept as sent.
      z.object({
        ...base,
        ok: z.literal(true).describe('True: the lab batch was rendered.'),
        batchId: z.string().describe('The id of the lab batch.'),
        lab: z
          .looseObject({
            batchId: z
              .string()
              .describe('The id of the lab batch, repeated inside the lab payload.'),
            message: z
              .looseObject({
                title: z.string().describe('The title of the rendered message.'),
                body: z.string().describe('The body of the rendered message.'),
              })
              .describe('The message the lab rendered from the batch.'),
            renderings: z
              .record(z.string(), rendering)
              .describe('The renderings of the batch, keyed by tracker name.'),
            payloadJson: z
              .looseObject({})
              .describe('The payload of the batch as the lab received it.'),
            screenshotUrl: z
              .string()
              .optional()
              .describe(
                'The address of the screenshot of the batch; present only with a screenshot.',
              ),
          })
          .describe('The lab payload the relay returns, kept as sent.'),
      }),
      z.object({
        ...base,
        ok: z.literal(true).describe('True: the mark was already filed, so nothing new was made.'),
        duplicate: z.literal(true).describe('Always true: the answer reports a duplicate.'),
        error: IngestError.optional().describe(
          'The duplicate notice; present when the relay sends one.',
        ),
      }),
      z.object({
        ...base,
        ok: z.literal(false).describe('False: only part of the batch was filed.'),
        ref: z.string().describe('The tracker reference of the first filed issue.'),
        batchId: z.string().describe('The id of the batch the relay recorded.'),
        filed: count.describe('How many marks of the batch were filed; 0 or more.'),
        total: count.describe('How many marks the batch held; 0 or more.'),
        error: IngestError.describe('Why the rest of the batch was not filed.'),
      }),
      z.strictObject({
        ...base,
        ok: z.literal(false).describe('False: the batch was refused.'),
        error: IngestError.describe('Why the batch was refused.'),
      }),
    ])
    .describe('The answer to an ingest post: filed, review, lab, duplicate, partial or refused.');
})();

const TEXT_CODES = ['bad_text', 'text_too_long'] as const;

// field names the rejected input for the text errors; quota_exceeded keeps its resetsAt.
export const IngestErrorBody = /* @__PURE__ */ (() =>
  z
    .union([
      z.object({
        code: z.enum(TEXT_CODES).describe('A text error: the text was rejected or too long.'),
        field: z
          .string()
          .describe('The name of the rejected input; always present for these codes.'),
      }),
      z.object({
        code: z
          .string()
          .min(1)
          // A pattern, not a refinement: the JSON Schema generation keeps it, so the published
          // schema sends bad_text and text_too_long to the branch that requires field.
          .regex(/^(?!(?:bad_text|text_too_long)$)/)
          .describe(
            'A machine-readable error code other than bad_text and text_too_long; not empty.',
          ),
        field: z.string().optional().describe('The name of the rejected input, when one applies.'),
        resetsAt: z
          .string()
          .optional()
          .describe(
            'When the quota resets; optional for every code here and not checked for format. The relay sends it as an ISO 8601 timestamp with quota_exceeded.',
          ),
      }),
    ])
    .describe(
      'The refusal body of an ingest operation: an error code, with a field for text errors.',
    ))();

export type ScreenshotPolicyAnswer = z.infer<typeof ScreenshotPolicyAnswer>;
export type ScreenshotUploadAnswer = z.infer<typeof ScreenshotUploadAnswer>;
export type VoiceAvailabilityAnswer = z.infer<typeof VoiceAvailabilityAnswer>;
export type VoiceTranscriptionAnswer = z.infer<typeof VoiceTranscriptionAnswer>;
export type IngestError = z.infer<typeof IngestError>;
export type IngestAck = z.infer<typeof IngestAck>;
export type IngestErrorBody = z.infer<typeof IngestErrorBody>;
