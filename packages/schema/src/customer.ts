import { z } from 'zod';
import { Plan } from './billing';
import { AdoWorkItemType, CUSTOMER_TRACKERS, GithubSink } from './customer-integration';

import { MemberRole } from './customer-members';

export * from './customer-integration';

// Customer surface: sites, tracker integrations and credential verification.
// A credential appears only in a request type, never in a view type.
//
// Status each error code travels with:
//   401 unauthorized
//   403 csrf, forbidden
//   404 not_found
//   400 bad_body, target_not_visible, confirmation_mismatch
//   402 account_paused
//   409 not_connected, site_limit, pull_request_required, subscription_live, no_subscription, no_sites,
//       not_editable, tracker_changed, already_in_account, member_limit, cannot_remove_owner,
//       refund_window_closed
//   422 credential_rejected, workspace_not_found, pull_request_not_found, pull_request_not_open, intake_not_enabled,
//       invite_invalid
//   429 rate_limited
//   502 file_failed, unreachable, unexpected_response, billing_failed, email_failed,
//       storage_failed, billing_unavailable
//   503 unavailable

export const MAX_SITE_ORIGINS = 10;
export const MAX_SITES_PER_ORG = 20;

export const SiteName = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .describe('Site name: 1 to 80 characters after trimming.');
export type SiteName = z.infer<typeof SiteName>;

const ExactOrigin = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/;
// One `*` in the leftmost host label, at least two more labels after it.
const OriginPattern = /^https?:\/\/[A-Za-z0-9-]*\*[A-Za-z0-9-]*(\.[A-Za-z0-9-]+){2,}(:\d{1,5})?$/;

export const SiteOrigin = z
  .string()
  .max(200)
  .refine((v) => ExactOrigin.test(v) || OriginPattern.test(v), { message: 'invalid origin' })
  .describe(
    'Origin of a site: http or https, a host and an optional port, at most 200 characters; one * is allowed in the leftmost host label.',
  );
export type SiteOrigin = z.infer<typeof SiteOrigin>;

export const SiteOrigins = z
  .array(SiteOrigin)
  .min(1)
  .max(MAX_SITE_ORIGINS)
  .refine((v) => v.filter((o) => o.includes('*')).length <= 1, {
    message: 'at most one wildcard pattern per site',
  })
  .describe('Origins of a site: 1 to 10 origins, at most one with a wildcard.');
export type SiteOrigins = z.infer<typeof SiteOrigins>;

export const CreateSite = z
  .strictObject({
    name: SiteName.describe('Site name.'),
    origins: SiteOrigins.describe('Site origins; one wildcard at most.'),
  })
  .describe('New site.');
export type CreateSite = z.infer<typeof CreateSite>;

export const SiteFiling = z
  .enum(['one', 'sub-tickets'])
  .describe('Filing of a multi-comment mark.');
export type SiteFiling = z.infer<typeof SiteFiling>;

export const UpdateSite = z
  .strictObject({
    name: SiteName.optional().describe('New name.'),
    origins: SiteOrigins.optional().describe('New origins.'),
    filing: SiteFiling.nullable().optional().describe('Filing; null resets it.'),
  })
  .refine((v) => v.name !== undefined || v.origins !== undefined || v.filing !== undefined, {
    message: 'at least one of name, origins or filing is required',
  })
  .describe('Site change; one member at least.');
export type UpdateSite = z.infer<typeof UpdateSite>;

export const VerifyTarget = z
  .strictObject({
    id: z.string().describe('Id.'),
    label: z.string().describe('Name.'),
    children: z
      .array(
        z
          .strictObject({
            id: z.string().describe('Id.'),
            label: z.string().describe('Name.'),
          })
          .describe('Child.'),
      )
      .optional()
      .describe('Children.'),
    intakeEnabled: z.boolean().optional().describe('Intake on.'),
  })
  .describe('Target.');
export type VerifyTarget = z.infer<typeof VerifyTarget>;

export const VerifyResponse = z
  .strictObject({
    account: z.string().describe('Account.'),
    targets: z.array(VerifyTarget).describe('Targets.'),
  })
  .describe('Answer.');
export type VerifyResponse = z.infer<typeof VerifyResponse>;

export const IntegrationView = z
  .strictObject({
    tracker: z.enum([...CUSTOMER_TRACKERS, 'webhook']).describe('Tracker.'),
    project: z.string().describe('Target project.'),
    projectId: z.string().optional().describe('Project id.'),
    workspace: z.string().optional().describe('Workspace.'),
    sink: GithubSink.optional().describe('GitHub sink.'),
    workItemType: AdoWorkItemType.optional().describe('ADO work item type.'),
    intake: z.literal(true).optional().describe('Plane: files to Intake.'),
    filedAs: z.enum(['passback', 'you']).optional().describe('Linear issue author.'),
    targetName: z.string().optional().describe('Name.'),
    account: z.string().describe('Tracker account.'),
    verifiedAt: z.iso.datetime().describe('Last verified.'),
    testedAt: z.iso.datetime().optional().describe('Last tested.'),
    credential: z.literal('set').describe('Credential is set.'),
    reconnectSince: z.iso.datetime().optional().describe('Reconnect needed since.'),
  })
  .describe('Tracker connection.');
export type IntegrationView = z.infer<typeof IntegrationView>;

export const SiteView = z
  .strictObject({
    siteId: z.string().describe('Site id.'),
    name: z.string().describe('Site name.'),
    origins: z
      .array(z.string().describe('One origin the widget may load on; may hold one * wildcard.'))
      .describe('Site origins.'),
    snippet: z.string().describe('Widget snippet.'),
    integration: IntegrationView.nullable().describe('Connection or null.'),
    lastSeen: z
      .strictObject({
        at: z.iso.datetime().describe('Seen at.'),
        origin: z.string().describe('Seen on origin.'),
      })
      .optional()
      .describe('Last widget load.'),
    createdAt: z.iso.datetime().describe('Created at.'),
    plan: Plan.optional().describe('Site plan.'),
    filing: SiteFiling.optional().describe(
      'How marks are filed; left out when the site has no choice.',
    ),
  })
  .describe('Site.');
export type SiteView = z.infer<typeof SiteView>;

export const SiteList = z.array(SiteView).describe('Sites.');
export type SiteList = z.infer<typeof SiteList>;

export const SeenCapabilities = z
  .strictObject({
    subscription: z.enum(['active', 'none']).describe('Subscription state.'),
    tracker: z.string().nullable().describe('Tracker or null.'),
  })
  .describe('Seen answer.');
export type SeenCapabilities = z.infer<typeof SeenCapabilities>;

export const MeView = z
  .strictObject({
    user: z
      .strictObject({
        id: z.string().describe('Id of the user.'),
        email: z.string().describe('Email address of the user.'),
        name: z.string().optional().describe('Display name; left out when the user has none.'),
      })
      .describe('The signed-in user.'),
    org: z
      .strictObject({
        id: z.string().describe('Id of the account.'),
        name: z.string().describe('Name of the account.'),
      })
      .describe('The account of the signed-in user.'),
    csrf: z.string().describe('Token to send back in the CSRF header of every change request.'),
    role: MemberRole.optional().describe(
      'Role of the user in the account: owner or member; left out when unknown.',
    ),
  })
  .describe('The signed-in user, their account and the CSRF token of the session.');
export type MeView = z.infer<typeof MeView>;

export const PullRequestSummary = z
  .strictObject({
    number: z
      .number()
      .int()
      .min(1)
      .max(2_147_483_647)
      .describe('Number of the pull request: a whole number from 1 to 2147483647.'),
    title: z.string().describe('Title of the pull request.'),
    branch: z.string().describe('Name of the head branch of the pull request.'),
  })
  .describe('One open pull request of the connected repository.');
export type PullRequestSummary = z.infer<typeof PullRequestSummary>;

export const PullRequestList = z
  .strictObject({
    pullRequests: z.array(PullRequestSummary).max(100).describe('Open pull requests; at most 100.'),
  })
  .describe('Open pull requests of the connected repository.');
export type PullRequestList = z.infer<typeof PullRequestList>;

export const TestMarkRequest = z
  .strictObject({
    pullRequest: z
      .number()
      .int()
      .min(1)
      .max(2_147_483_647)
      .optional()
      .describe('Target pull request.'),
  })
  .describe('Test mark.');
export type TestMarkRequest = z.infer<typeof TestMarkRequest>;

export const TestMarkResponse = z
  .strictObject({
    ref: z.string().describe('Filed ref.'),
    url: z.url().optional().describe('Filed URL.'),
  })
  .describe('Test mark result.');
export type TestMarkResponse = z.infer<typeof TestMarkResponse>;

const Count = z.number().int().nonnegative().describe('Count: a whole number, zero or more.');

export const SiteStatsDay = z
  .strictObject({
    day: z.iso.date().describe('UTC day.'),
    comments: Count.describe('Comments.'),
  })
  .describe('Day count.');
export type SiteStatsDay = z.infer<typeof SiteStatsDay>;

export const SiteStatsView = z
  .strictObject({
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/)
      .describe('UTC month.'),
    comments: Count.describe('Comments.'),
    included: z.number().int().positive().describe('Monthly allowance.'),
    filed: Count.describe('Filed.'),
    failed: Count.describe('Failed.'),
    days: z.array(SiteStatsDay).length(14).describe('Last 14 days, oldest first.'),
  })
  .describe('Site stats.');
export type SiteStatsView = z.infer<typeof SiteStatsView>;

export const CustomerErrorCode = z
  .enum([
    'unauthorized',
    'csrf',
    'not_found',
    'bad_body',
    'rate_limited',
    'not_connected',
    'file_failed',
    'site_limit',
    'target_not_visible',
    'credential_rejected',
    'workspace_not_found',
    'unreachable',
    'unexpected_response',
    'pull_request_required',
    'pull_request_not_found',
    'pull_request_not_open',
    'account_paused',
    'subscription_live',
    'no_subscription',
    'no_sites',
    'billing_failed',
    'reconnect_needed',
    'intake_not_enabled',
    'not_editable',
    'tracker_changed',
    'forbidden',
    'already_in_account',
    'invite_invalid',
    'member_limit',
    'cannot_remove_owner',
    'email_failed',
    'refund_window_closed',
    'confirmation_mismatch',
    'storage_failed',
    'billing_unavailable',
    'unavailable',
  ])
  .describe(
    'Machine-readable code of a customer error answer, one of: unauthorized, csrf, not_found, bad_body, rate_limited, not_connected, file_failed, site_limit, target_not_visible, credential_rejected, workspace_not_found, unreachable, unexpected_response, pull_request_required, pull_request_not_found, pull_request_not_open, account_paused, subscription_live, no_subscription, no_sites, billing_failed, reconnect_needed, intake_not_enabled, not_editable, tracker_changed, forbidden, already_in_account, invite_invalid, member_limit, cannot_remove_owner, email_failed, refund_window_closed, confirmation_mismatch, storage_failed, billing_unavailable, unavailable.',
  );
export type CustomerErrorCode = z.infer<typeof CustomerErrorCode>;

export const CustomerError = z
  .object({
    code: CustomerErrorCode.describe('Code of the error: one of the customer error codes.'),
  })
  .describe('Answer of a failed customer request.');
export type CustomerError = z.infer<typeof CustomerError>;
