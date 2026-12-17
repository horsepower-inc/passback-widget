import { z } from 'zod';

// Billing surface: one subscription per account, each site a line priced by its plan.
export const PLANS = ['base', 'premium'] as const;
export const Plan = z.enum(PLANS).describe('Site plan: base or premium.');
export type Plan = z.infer<typeof Plan>;

export type PlanEntry = { name: string; monthCents: number; yearCents: number };
export type PlanCatalog = Record<Plan, PlanEntry>;

// The one place plan names and prices are written, in US cents per site.
export const PLAN_CATALOG: PlanCatalog = {
  base: { name: 'Hobby', monthCents: 600, yearCents: 6000 },
  premium: { name: 'Pro', monthCents: 2000, yearCents: 18000 },
};

// US cents per site per month.
export const PLAN_PRICE_CENTS = {
  base: PLAN_CATALOG.base.monthCents,
  premium: PLAN_CATALOG.premium.monthCents,
} as const;

// US cents per site per year, charged once.
export const PLAN_YEAR_PRICE_CENTS = {
  base: PLAN_CATALOG.base.yearCents,
  premium: PLAN_CATALOG.premium.yearCents,
} as const;

export const BILLING_INTERVALS = ['month', 'year'] as const;
export const BillingInterval = z
  .enum(BILLING_INTERVALS)
  .describe('Billing interval: month or year.');
export type BillingInterval = z.infer<typeof BillingInterval>;

export const SetBillingInterval = z
  .strictObject({
    interval: BillingInterval.describe(
      'The billing interval to switch the subscription to: month or year.',
    ),
  })
  .describe('The body that sets the billing interval of the subscription.');
export type SetBillingInterval = z.infer<typeof SetBillingInterval>;

// The body of the Checkout call; absent means month.
export const StartPaying = z
  .strictObject({
    interval: BillingInterval.optional().describe(
      'The billing interval the Checkout call charges: month or year; absent means month.',
    ),
  })
  .describe('The body of the Checkout call that starts a paid subscription.');
export type StartPaying = z.infer<typeof StartPaying>;

// prettier-ignore
export const ACCOUNT_STATES = ['trial', 'active', 'past_due', 'grace', 'paused', 'canceled', 'ended'] as const;
export const AccountState = z
  .enum(ACCOUNT_STATES)
  .describe(
    'Where the account stands in its billing life: trial, active, past_due, grace, paused, canceled or ended.',
  );
export type AccountState = z.infer<typeof AccountState>;

export const SetSitePlan = z
  .strictObject({ plan: Plan.describe('The plan to move the site to: base or premium.') })
  .describe('The body that sets the plan of one site.');
export type SetSitePlan = z.infer<typeof SetSitePlan>;

// The address of Stripe's Checkout page or customer portal.
export const BillingRedirect = z
  .strictObject({ url: z.url().describe('The absolute address to send the browser to.') })
  .describe('The address of the hosted Checkout page or customer portal.');
export type BillingRedirect = z.infer<typeof BillingRedirect>;

export const InvoiceView = z
  .strictObject({
    id: z.string().describe('The invoice identifier.'),
    createdAt: z.iso
      .datetime()
      .describe('When the invoice was created, as an ISO 8601 date and time.'),
    amountCents: z.number().int().describe('The invoice total in US cents, a whole number.'),
    status: z
      .enum(['draft', 'open', 'paid', 'uncollectible', 'void'])
      .describe('The invoice status: draft, open, paid, uncollectible or void.'),
    pdfUrl: z
      .url()
      .nullable()
      .describe('The address of the invoice as a PDF; null when there is none.'),
  })
  .describe('One invoice of the account.');
export type InvoiceView = z.infer<typeof InvoiceView>;

export const BillingSiteLine = z
  .strictObject({
    siteId: z.string().describe('The identifier of the site.'),
    name: z.string().describe('The display name of the site.'),
    plan: Plan.describe('The plan the site is charged on: base or premium.'),
  })
  .describe('One site of the account with the plan it is charged on.');
export type BillingSiteLine = z.infer<typeof BillingSiteLine>;

const when = (what: string) => z.iso.datetime().nullable().describe(what);

export const BillingView = z
  .strictObject({
    state: AccountState.describe(
      'Where the account stands in its billing life: trial, active, past_due, grace, paused, canceled or ended.',
    ),
    subscribed: z
      .boolean()
      .describe('Whether a live subscription exists: true means no Checkout, the portal instead.'),
    trialEndsAt: when(
      'When the trial ends, as an ISO 8601 date and time; null when there is no trial.',
    ),
    graceEndsAt: when(
      'When the grace period ends, as an ISO 8601 date and time; null outside grace.',
    ),
    cancelAt: when(
      'The end of the paid period while a cancel is pending, as an ISO 8601 date and time; null otherwise.',
    ),
    nextInvoiceAt: when(
      'When the next invoice is due, as an ISO 8601 date and time; null when none is planned.',
    ),
    perMonthCents: z
      .number()
      .int()
      .min(0)
      .describe(
        'What the account sites cost per month on the monthly prices, in US cents, 0 or more.',
      ),
    interval: BillingInterval.optional().describe(
      "The live subscription's interval, or the one a new Checkout would use: month or year.",
    ),
    perYearCents: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe(
        'What the account sites cost per year on the yearly prices, in US cents, 0 or more.',
      ),
    sites: z.array(BillingSiteLine).describe('The sites of the account, each with its plan.'),
    // prettier-ignore
    cardLast4: z.string().regex(/^\d{4}$/).nullable().describe('The card on file; null when there is no card.'),
    amountDueCents: z
      .number()
      .int()
      .min(0)
      .nullable()
      .optional()
      .describe(
        'What could not be charged while a payment is failing, in US cents, 0 or more; absent or null otherwise.',
      ),
    nextRetryAt: z.iso
      .datetime()
      .nullable()
      .optional()
      .describe(
        'When the next charge attempt happens, as an ISO 8601 date and time; absent or null when none is planned.',
      ),
    refundUntil: z.iso
      .datetime()
      .nullable()
      .optional()
      .describe(
        'The end of the 14-day full-refund window, as an ISO 8601 date and time; absent or null outside it.',
      ),
    refundCents: z
      .number()
      .int()
      .min(0)
      .nullable()
      .optional()
      .describe(
        'What a full refund returns, in US cents, 0 or more; present with refundUntil, absent or null outside the window.',
      ),
    invoices: z.array(InvoiceView).describe('The invoices of the account.'),
  })
  .describe('The billing state of the account: subscription, sites, prices and invoices.');
export type BillingView = z.infer<typeof BillingView>;

export const BILLING_CANCEL_OUTCOMES = ['period_end', 'resumed', 'refunded'] as const;
export const BillingCancelOutcome = z
  .enum(BILLING_CANCEL_OUTCOMES)
  .describe(
    'What a cancel call did: period_end (cancel at the end of the period), resumed or refunded.',
  );
export type BillingCancelOutcome = z.infer<typeof BillingCancelOutcome>;

// The body of cancel (period_end), resume (resumed) and cancel-refund (refunded); the three calls take no request body.
export const BillingCancelResult = z
  .strictObject({
    outcome: BillingCancelOutcome.describe('What the call did: period_end, resumed or refunded.'),
  })
  .describe('The answer of the cancel, resume and cancel-refund calls.');
export type BillingCancelResult = z.infer<typeof BillingCancelResult>;
