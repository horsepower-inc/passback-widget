import { z } from 'zod';
import { BillingInterval } from './billing';

// Each schema is a pure IIFE so a bundle that imports another export (packages/cli) drops it.

// The answer of PUT /v1/billing/interval in interval.controller.ts.
export const BillingIntervalAnswer = /* @__PURE__ */ (() =>
  z
    .strictObject({
      interval: BillingInterval.describe(
        'The billing interval now chosen for the subscription: month or year.',
      ),
    })
    .describe('The answer of a billing interval change: the interval that was chosen.'))();

// The answer of POST /v1/stripe/webhook in webhook.controller.ts.
export const WebhookAck = /* @__PURE__ */ (() =>
  z
    .strictObject({
      received: z
        .literal(true)
        .describe('Always true: the event was received, so the sender stops retrying it.'),
    })
    .describe('The acknowledgement of a payment webhook event.'))();

// The request of POST /v1/stripe/webhook: the raw signed event. The service reads only these three
// members and ignores the rest, so the schema keeps every other member and narrows nothing.
export const StripeWebhookEvent = /* @__PURE__ */ (() =>
  z
    .looseObject({
      type: z
        .string()
        .describe(
          'The event type. Only subscription created, updated and deleted events are applied; every other type is acknowledged and ignored.',
        ),
      created: z
        .number()
        .int()
        .describe(
          'When the event was created, as a whole number of seconds since the epoch. An event older than the stored state is stale.',
        ),
      data: z
        .looseObject({
          object: z
            .looseObject({})
            .describe('The subscription as the payment provider sent it, with any members.'),
        })
        .describe('The payload of the event, holding the subscription.'),
    })
    .describe('The signed payment webhook event; any further member is accepted and kept.'))();
