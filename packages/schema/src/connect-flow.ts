import { z } from 'zod';

// Pure IIFE so a bundle that imports another export drops it.
// The answer of POST /v1/customer/sites/{siteId}/connect/{tracker} in connect.controller.ts.
export const ConnectStarted = /* @__PURE__ */ (() =>
  z
    .object({
      url: z.string().describe('The provider address to open so the customer can authorize.'),
      handle: z.string().describe('The handle of the connect flow, polled for its state.'),
    })
    .describe(
      'The answer of a connect start: the provider address to open and the flow handle.',
    ))();

// Pure IIFE so a bundle that imports another export drops it.
// The answer of GET /v1/customer/connect/flows/{handle} in connect.controller.ts.
export const ConnectFlowState = /* @__PURE__ */ (() =>
  z
    .object({
      state: z
        .enum(['waiting', 'ready', 'failed'])
        .describe('Where the flow stands: waiting for the provider, ready, or failed.'),
      tracker: z
        .enum(['linear', 'jira', 'trello', 'gitlab', 'notion', 'clickup', 'github'])
        .describe('The tracker the flow connects: one of the seven the connect controller serves.'),
      failure: z
        .enum(['denied', 'exchange_failed', 'install_requested', 'installation_not_yours'])
        .optional()
        .describe('Why the flow failed; present only when the state is failed.'),
    })
    .describe('The state of a connect flow, with the failure when it failed.'))();

// Pure IIFE so a bundle that imports another export drops it.
// The HTML page GET /v1/customer/connect/{tracker}/callback answers for every provider return.
export const ConnectReturnPage = /* @__PURE__ */ (() =>
  z.string().describe('The HTML landing page every provider return answers with.'))();
