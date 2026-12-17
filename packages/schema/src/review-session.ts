import { z } from 'zod';

// Each schema is a pure IIFE so a bundle that imports another export (packages/cli) drops it.
// Request and answer bodies of the three session operations.

const Review = /* @__PURE__ */ (() => z.string().describe('The review session token.'))();
const Short = /* @__PURE__ */ (() =>
  z.string().min(1).max(64).describe('A short identifier of 1 to 64 characters.'))();

export const ReviewReadRequest = /* @__PURE__ */ (() =>
  z
    .object({
      v: z.literal(1).describe('The request version; always 1.'),
      review: Review,
      after: z
        .string()
        .max(128)
        .optional()
        .describe('The cursor of the last comment already seen; at most 128 characters.'),
    })
    .describe('Reads a review session, optionally only what is new after a cursor.'))();

export const ReviewOverruleRequest = /* @__PURE__ */ (() =>
  z
    .object({
      v: z.literal(1).describe('The request version; always 1.'),
      review: Review,
      comment: Short.describe('The id of the comment to overrule.'),
      label: Short.describe('The key of the label to give the comment.'),
    })
    .describe('Overrules the label of one comment in a review session.'))();

export const ReviewFinishRequest = /* @__PURE__ */ (() =>
  z
    .object({
      v: z.literal(1).describe('The request version; always 1.'),
      review: Review,
      finish: z.literal('send_back').describe('The finish action; only send_back exists.'),
      finish_id: Short.describe('A caller-chosen id that makes a repeated finish safe.'),
      checks: z
        .array(
          z
            .object({
              comment: z.string().describe('The id of the comment the verdict is about.'),
              verdict: z
                .enum(['fixed', 'still_wrong'])
                .describe('Whether the reviewer found the comment fixed or still wrong.'),
            })
            .describe('The reviewer verdict on one comment.'),
        )
        .max(200)
        .optional()
        .describe('The verdicts of the reviewer, at most 200; omitted when none were given.'),
    })
    .describe('Finishes a review session and sends the comments back.'))();

export const ReviewSession = /* @__PURE__ */ (() =>
  z
    .object({
      v: z.literal(1).describe('The answer version; always 1.'),
      state: z.literal('open').describe('The session state; only open sessions are answered.'),
      title: z.string().describe('The title of the feature under review.'),
      version: z.string().describe('The version of the feature under review.'),
      round: z.number().describe('The number of the review round.'),
      check: z.string().describe('The check the reviewer is asked to make.'),
      labels: z
        .array(
          z
            .object({
              key: z.string().describe('The key of the label.'),
              label: z.string().describe('The words shown for the label.'),
            })
            .describe('One label a comment can carry.'),
        )
        .describe('The labels a reviewer may give a comment.'),
      finish: z
        .array(
          z
            .object({
              key: z.literal('send_back').describe('The finish action; only send_back exists.'),
              label: z.string().describe('The words shown on the finish action.'),
              enabled: z.boolean().describe('Whether the finish action may be used now.'),
              note: z
                .string()
                .optional()
                .describe('Why the action is disabled; present only when it is.'),
            })
            .describe('One way to finish the session.'),
        )
        .describe('The ways the session can be finished.'),
      fixes: z
        .array(
          z
            .object({
              comment: z.string().describe('The id of the comment the fix answers.'),
              text: z.string().describe('What was changed to fix the comment.'),
              line: z.string().describe('The one-line summary of the fix.'),
            })
            .describe('One fix made for a comment.'),
        )
        .optional()
        .describe('The fixes made since the last round; omitted when there are none.'),
      featureUrl: z.string().describe('The address of the feature to review.'),
      expiresAt: z.string().describe('When the session expires, as a timestamp.'),
      cursor: z.string().describe('The cursor to pass as after to read only newer comments.'),
      comments: z
        .array(
          z
            .object({
              id: z.string().describe('The id of the comment.'),
              mark: z.string().describe('The id of the mark the comment belongs to.'),
              text: z.string().describe('The words of the comment.'),
              label: z.string().nullable().describe('The key of the label given; null if none.'),
              status: z.string().describe('The tracker status of the comment.'),
              tone: z
                .enum(['plain', 'ask'])
                .describe('Whether the comment is plain or a question.'),
              overruled: z.boolean().describe('Whether the label was overruled by a reviewer.'),
              question: z
                .string()
                .optional()
                .describe('The question put to the reviewer; present for the ask tone.'),
            })
            .describe('One comment of the session.'),
        )
        .describe('The comments of the session.'),
    })
    .describe('An open review session: its comments, labels and ways to finish.'))();

export const ReviewOverruleAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      v: z.literal(1).describe('The answer version; always 1.'),
      comment: z.string().describe('The id of the overruled comment.'),
      status: z.string().describe('The status of the comment after the change.'),
    })
    .describe('The answer to an overrule: the comment and its new status.'))();

export const ReviewFinishAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      v: z.literal(1).describe('The answer version; always 1.'),
      summary: z
        .array(
          z
            .object({
              label: z.string().describe('The name of the summary line.'),
              value: z.string().describe('The value of the summary line.'),
            })
            .describe('One line of the summary.'),
        )
        .describe('The summary lines shown when the session is sent back.'),
    })
    .describe('The answer to a finish: the summary of what was sent back.'))();

export const ReviewRefusal = /* @__PURE__ */ (() =>
  z
    .discriminatedUnion('code', [
      z.object({
        code: z
          .literal('bad_review')
          .describe(
            'The request body is invalid, such as a wrong version or an out-of-range field; a malformed review id is answered with review_not_found instead.',
          ),
      }),
      z.object({
        code: z
          .literal('review_not_found')
          .describe('No such review session exists, or the review id is malformed.'),
      }),
      z.object({ code: z.literal('review_finished').describe('The session is already finished.') }),
      z.object({ code: z.literal('review_expired').describe('The session has expired.') }),
      z.object({
        code: z.literal('review_held').describe('Some comments are held and block the finish.'),
        comments: z
          .array(z.string())
          .default([])
          .describe('The ids of the held comments; empty when none are named.'),
      }),
      z.object({ code: z.literal('file_failed').describe('Filing the comments failed.') }),
    ])
    .describe('The refusal body of a review operation, told apart by its code.'))();

export type ReviewReadRequest = z.infer<typeof ReviewReadRequest>;
export type ReviewOverruleRequest = z.infer<typeof ReviewOverruleRequest>;
export type ReviewFinishRequest = z.infer<typeof ReviewFinishRequest>;
export type ReviewSession = z.infer<typeof ReviewSession>;
export type ReviewOverruleAnswer = z.infer<typeof ReviewOverruleAnswer>;
export type ReviewFinishAnswer = z.infer<typeof ReviewFinishAnswer>;
export type ReviewRefusal = z.infer<typeof ReviewRefusal>;
