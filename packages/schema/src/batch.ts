import { z } from 'zod';
import { Payload } from './payload';

// A send is a Batch; a single mark is a batch of one.

export const MAX_BATCH_MARKS = 20;

export const Batch = /* @__PURE__ */ (() =>
  z
    .object({
      schemaVersion: z.literal(1).describe('The batch version, always 1.'),
      id: z
        .string()
        .regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/)
        .describe('The batch id, a 26-character ULID.'),
      title: z.string().optional().describe('A title for the send, when the person gave one.'),
      target: z
        .object({
          parent: z
            .string()
            .min(1)
            .describe('The tracker item the marks are filed under, not empty.'),
        })
        .optional()
        .describe('Where to file the marks, when not the default.'),
      pullRequest: z
        .number()
        .int()
        .min(1)
        .max(2_147_483_647)
        .optional()
        .describe('The pull request number the marks refer to, from 1 to 2147483647.'),
      // filing 'one' = file all marks as one tracker item.
      // filing absent = one item per mark.
      filing: z
        .literal('one')
        .optional()
        .describe(
          'The value one files all marks as one tracker item; absent files one item per mark.',
        ),
      // The review session these marks are comments on; never reaches a tracker filer.
      review: z
        .string()
        .regex(/^[a-z2-7]{26}$/)
        .optional()
        .describe(
          'The review session these marks are comments on, 26 lowercase base32 characters.',
        ),
      createdAt: z.iso
        .datetime()
        .describe('When the batch was made, as an ISO 8601 date and time.'),
      marks: z
        .array(Payload.describe('One mark of the batch.'))
        .min(1)
        .max(MAX_BATCH_MARKS)
        .describe('The marks of the send, from 1 to 20.'),
    })
    .describe('A send: one or more marks made together; a single mark is a batch of one.'))();

export type Batch = z.infer<typeof Batch>;

/** Validates unknown input against the v1 batch schema; throws a ZodError on mismatch. */
export function parseBatch(input: unknown): Batch {
  return Batch.parse(input);
}
