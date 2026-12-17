import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  AccountState,
  ACCOUNT_STATES,
  BILLING_CANCEL_OUTCOMES,
  BillingCancelResult,
  BillingRedirect,
  BillingInterval,
  BillingView,
  BILLING_INTERVALS,
  PLAN_CATALOG,
  PLAN_PRICE_CENTS,
  PLAN_YEAR_PRICE_CENTS,
  PLANS,
  SetBillingInterval,
  SetSitePlan,
  StartPaying,
} from './billing';
import { CustomerErrorCode, SiteView } from './customer';

it('the plan catalog names Hobby and Pro and keeps the prices', () => {
  expect(PLAN_CATALOG).toEqual({
    base: { name: 'Hobby', monthCents: 600, yearCents: 6000 },
    premium: { name: 'Pro', monthCents: 2000, yearCents: 18000 },
  });
  for (const plan of PLANS) {
    expect(PLAN_PRICE_CENTS[plan]).toBe(PLAN_CATALOG[plan].monthCents);
    expect(PLAN_YEAR_PRICE_CENTS[plan]).toBe(PLAN_CATALOG[plan].yearCents);
  }
});

const trial = {
  state: 'trial',
  subscribed: false,
  trialEndsAt: '2026-10-19T00:00:00Z',
  graceEndsAt: null,
  cancelAt: null,
  nextInvoiceAt: null,
  perMonthCents: 500,
  sites: [{ siteId: 'site_1', name: 'Shop', plan: 'base' }],
  cardLast4: null,
  invoices: [],
};

const invoice = {
  id: 'in_1',
  createdAt: '2026-10-01T00:00:00Z',
  amountCents: 2000,
  status: 'paid',
  pdfUrl: 'https://pay.stripe.com/invoice/in_1/pdf',
};

const site = {
  siteId: 'site_1',
  name: 'Shop',
  origins: ['https://shop.example.com'],
  snippet: '<script></script>',
  integration: null,
  createdAt: '2026-10-01T00:00:00Z',
};

describe('billing schemas', () => {
  it('prices Base at 600 cents and Premium at 2000 cents a month', () => {
    expect(PLANS).toEqual(['base', 'premium']);
    expect(PLAN_PRICE_CENTS).toEqual({ base: 600, premium: 2000 });
  });

  it('knows the two billing intervals and the yearly prices', () => {
    expect(BILLING_INTERVALS).toEqual(['month', 'year']);
    expect(BillingInterval.safeParse('year').success).toBe(true);
    expect(BillingInterval.safeParse('week').success).toBe(false);
    expect(PLAN_YEAR_PRICE_CENTS).toEqual({ base: 6000, premium: 18000 });
  });

  it('accepts month and year for a Checkout and for an interval switch and nothing else', () => {
    for (const interval of ['month', 'year']) {
      expect(SetBillingInterval.safeParse({ interval }).success).toBe(true);
      expect(StartPaying.safeParse({ interval }).success).toBe(true);
    }
    expect(StartPaying.safeParse({}).success).toBe(true);
    expect(SetBillingInterval.safeParse({}).success).toBe(false);
    for (const bad of [{ interval: 'week' }, { interval: null }, { interval: 'year', x: 1 }]) {
      expect(SetBillingInterval.safeParse(bad).success).toBe(false);
      expect(StartPaying.safeParse(bad).success).toBe(false);
    }
    expect(StartPaying.safeParse({ x: 1 }).success).toBe(false);
  });

  it('parses a billing view with and without the interval and the yearly total', () => {
    expect(BillingView.safeParse(trial).success).toBe(true);
    expect(BillingView.safeParse({ ...trial, interval: 'year', perYearCents: 6000 }).success).toBe(
      true,
    );
    expect(BillingView.safeParse({ ...trial, interval: 'week' }).success).toBe(false);
    expect(BillingView.safeParse({ ...trial, perYearCents: -1 }).success).toBe(false);
  });

  it('parses a billing view with and without the amount due, the next retry and the refund window', () => {
    const due = {
      amountDueCents: 2000,
      nextRetryAt: '2026-10-25T00:00:00Z',
      refundUntil: '2026-11-02T00:00:00Z',
    };
    expect(BillingView.safeParse({ ...trial, ...due }).success).toBe(true);
    expect(
      BillingView.safeParse({
        ...trial,
        amountDueCents: null,
        nextRetryAt: null,
        refundUntil: null,
      }).success,
    ).toBe(true);
    expect(BillingView.safeParse(trial).success).toBe(true);
    expect(BillingView.safeParse({ ...trial, nextRetryAt: 'tomorrow' }).success).toBe(false);
    expect(BillingView.safeParse({ ...trial, refundUntil: 'soon' }).success).toBe(false);
    expect(BillingView.safeParse({ ...trial, amountDueCents: -1 }).success).toBe(false);
  });

  it('parses BillingView with refundCents set, null or absent and refuses a negative or fractional one', () => {
    const view = trial;
    expect(BillingView.safeParse({ ...view, refundCents: 30000 }).success).toBe(true);
    expect(BillingView.safeParse({ ...view, refundCents: 0 }).success).toBe(true);
    expect(BillingView.safeParse({ ...view, refundCents: null }).success).toBe(true);
    expect(BillingView.safeParse(view).success).toBe(true);
    expect(BillingView.safeParse({ ...view, refundCents: -1 }).success).toBe(false);
    expect(BillingView.safeParse({ ...view, refundCents: 10.5 }).success).toBe(false);
  });

  it('answers the cancel result for each outcome and refuses any other', () => {
    expect(BILLING_CANCEL_OUTCOMES).toEqual(['period_end', 'resumed', 'refunded']);
    for (const outcome of BILLING_CANCEL_OUTCOMES) {
      expect(BillingCancelResult.safeParse({ outcome }).success).toBe(true);
    }
    expect(BillingCancelResult.safeParse({ outcome: 'canceled' }).success).toBe(false);
    expect(BillingCancelResult.safeParse({}).success).toBe(false);
    expect(BillingCancelResult.safeParse({ outcome: 'refunded', x: 1 }).success).toBe(false);
  });

  it('names refund_window_closed after email_failed in the customer error codes', () => {
    const values = CustomerErrorCode.options;
    expect(values[values.indexOf('email_failed') + 1]).toBe('refund_window_closed');
  });

  it('an amount due is any non-negative integer and never a fraction or a negative', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, min: -1e6, max: 1e6 }), (n) => {
        const ok = BillingView.safeParse({ ...trial, amountDueCents: n }).success;
        expect(ok).toBe(Number.isInteger(n) && n >= 0);
      }),
    );
  });

  it('knows the seven account states, ended last, and refuses any other', () => {
    expect(ACCOUNT_STATES).toEqual([
      'trial',
      'active',
      'past_due',
      'grace',
      'paused',
      'canceled',
      'ended',
    ]);
    for (const s of ACCOUNT_STATES) expect(AccountState.safeParse(s).success).toBe(true);
    expect(AccountState.safeParse('checkout_open').success).toBe(false);
  });

  it('sets a site plan to base or premium and nothing else', () => {
    expect(SetSitePlan.safeParse({ plan: 'base' }).success).toBe(true);
    expect(SetSitePlan.safeParse({ plan: 'premium' }).success).toBe(true);
    expect(SetSitePlan.safeParse({ plan: null }).success).toBe(false);
    expect(SetSitePlan.safeParse({ plan: 'gold' }).success).toBe(false);
    expect(SetSitePlan.safeParse({ plan: 'base', x: 1 }).success).toBe(false);
  });

  it('parses a billing view in trial with no subscription and one with an invoice', () => {
    expect(BillingView.safeParse(trial).success).toBe(true);
    const active = {
      ...trial,
      state: 'active',
      subscribed: true,
      trialEndsAt: null,
      nextInvoiceAt: '2026-11-01T00:00:00Z',
      perMonthCents: 2000,
      sites: [...trial.sites, { siteId: 'site_2', name: 'Blog', plan: 'premium' }],
      cardLast4: '4242',
      invoices: [invoice, { ...invoice, id: 'in_0', pdfUrl: null }],
    };
    expect(BillingView.safeParse(active).success).toBe(true);
  });

  it('refuses a card value that is not four digits and an invoice without a pdfUrl key', () => {
    for (const c of ['424', '42424', 'abcd']) {
      expect(BillingView.safeParse({ ...trial, cardLast4: c }).success).toBe(false);
    }
    const noPdf: Partial<typeof invoice> = { ...invoice };
    delete noPdf.pdfUrl;
    expect(BillingView.safeParse({ ...trial, invoices: [noPdf] }).success).toBe(false);
  });

  it('parses a redirect only when it carries an address', () => {
    expect(
      BillingRedirect.safeParse({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' }).success,
    ).toBe(true);
    expect(BillingRedirect.safeParse({}).success).toBe(false);
    expect(BillingRedirect.safeParse({ url: 'not a url' }).success).toBe(false);
  });

  it('a site view parses with a plan and without one', () => {
    expect(SiteView.safeParse(site).success).toBe(true);
    expect(SiteView.safeParse({ ...site, plan: 'premium' }).success).toBe(true);
    expect(SiteView.safeParse({ ...site, plan: 'gold' }).success).toBe(false);
  });

  it('knows the five billing error codes', () => {
    for (const c of [
      'account_paused',
      'subscription_live',
      'no_subscription',
      'no_sites',
      'billing_failed',
    ]) {
      expect(CustomerErrorCode.safeParse(c).success).toBe(true);
    }
  });
});

it('the twenty-dollar plan is named Pro', () => {
  expect(PLAN_CATALOG.premium.name).toBe('Pro');
  expect(PLAN_CATALOG.premium.monthCents).toBe(2000);
});
