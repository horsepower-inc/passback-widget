import { z } from 'zod';

// Pure IIFE so a bundle that imports another export drops it.
// The RFC 9457 body apps/api/src/shared/http/envelope.filter.ts sends for every failure:
// type, title, status and detail are built from the status and the code, then the members the
// failure carries (code, field, comments, ...) follow and are allowed through.
export const Problem = /* @__PURE__ */ (() =>
  z
    .looseObject({
      type: z.string().describe('Problem type URI; about:blank when the status says it all.'),
      title: z.string().describe('The HTTP status text of the response.'),
      status: z.number().int().describe('The HTTP status code of the response.'),
      detail: z.string().describe('The failure code with underscores as spaces.'),
      code: z.string().describe('Machine-readable failure code.'),
    })
    .describe(
      'The RFC 9457 problem body every API operation answers with on failure; members the failure carries beyond these five are kept.',
    ))();
