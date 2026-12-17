import { z } from 'zod';

// Each schema is a pure IIFE so a bundle that imports another export (packages/cli) drops it.
// The answers of the admin, health, version, metrics and lab verdict controllers under apps/api.

export const AdminSite = /* @__PURE__ */ (() =>
  z
    .object({
      siteId: z.string().min(1).describe('Identifier of the configured site.'),
      origins: z
        .array(z.string().describe('One allowed web origin, scheme and host without a path.'))
        .describe('The web origins the site accepts marks from.'),
      tracker: z
        .string()
        .min(1)
        .describe(
          'The tracker the site files to: linear, plane, github, asana, factory-tracker or webhook.',
        ),
      project: z
        .string()
        .describe('The tracker project the site files into; owner/repo for the github tracker.'),
      projectId: z
        .string()
        .optional()
        .describe(
          'The tracker project id, present only when configured; only a linear site can carry it.',
        ),
      workspace: z
        .string()
        .optional()
        .describe(
          'The tracker workspace, present only when configured; only a plane or factory-tracker site can carry it, and a factory-tracker site requires it.',
        ),
    })
    .describe(
      'One configured site as the admin site list describes it; it carries no credential.',
    ))();

export const AdminSiteList = /* @__PURE__ */ (() =>
  z
    .object({
      sites: z.array(AdminSite).describe('Every configured site.'),
    })
    .describe('Answer of the admin site list: the configured sites.'))();

const AdminMark = /* @__PURE__ */ (() =>
  z
    .object({
      at: z.string().describe('When the entry was written, an ISO 8601 timestamp.'),
      siteId: z.string().describe('The site the entry belongs to.'),
      tracker: z
        .string()
        .describe('The tracker the batch was filed to, or lab-verdict for a lab verdict.'),
      batchId: z
        .string()
        .describe('Identifier of the batch of marks (the build for a lab verdict).'),
      ref: z
        .string()
        .describe(
          'The reference of the filed issue (pass or fail for a lab verdict); empty when filing failed before an issue was created.',
        ),
      refs: z
        .array(z.string().describe('One reference of a filed issue.'))
        .describe('Every reference filed for the batch.'),
      filed: z.number().int().min(0).describe('How many marks of the batch were filed.'),
      total: z.number().int().min(0).describe('How many marks the batch held.'),
      screenshot: z
        .enum(['attached', 'linked', 'dropped'])
        .optional()
        .describe(
          'What became of the screenshot: attached, linked or dropped; absent when none was sent.',
        ),
      failure: z.string().optional().describe('Why filing failed, present only on a failed batch.'),
    })
    .describe('One entry of the mark ledger.'))();

export const AdminMarkList = /* @__PURE__ */ (() =>
  z
    .object({
      siteId: z.string().describe('The site whose marks are listed.'),
      marks: z
        .array(AdminMark)
        .describe(
          'The site ledger entries, newest first, at most the limit asked (1 to 500, default 50).',
        ),
    })
    .describe('Answer of the admin mark list.'))();

export const ScreenshotPurgeAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      siteId: z.string().describe('The site whose screenshots were purged.'),
      deleted: z.number().int().min(0).describe('How many stored screenshots were deleted.'),
    })
    .describe('Answer of a screenshot purge, for one site or one object.'))();

export const HealthAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      ok: z
        .boolean()
        .describe('True when the process and its store answer; false comes with status 503.'),
    })
    .describe('Answer of the liveness probe.'))();

export const ReadinessReport = /* @__PURE__ */ (() =>
  z
    .object({
      ready: z.boolean().describe('True when every check passed; false comes with status 503.'),
      checks: z
        .array(
          z
            .object({
              name: z.string().describe('Name of the readiness check.'),
              ok: z.boolean().describe('Whether the check passed.'),
            })
            .describe('The outcome of one readiness check.'),
        )
        .describe('One outcome per readiness check.'),
    })
    .describe('Answer of the readiness probe.'))();

export const VersionAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      sha: z.string().describe('The commit the running build was made from, or unknown.'),
    })
    .describe('Answer of the version probe.'))();

export const MetricsOutput = /* @__PURE__ */ (() =>
  z
    .string()
    .describe(
      'Metrics in the Prometheus text exposition format (text/plain; version=0.0.4), one sample per line.',
    ))();

export const LabVerdictRequest = /* @__PURE__ */ (() =>
  z
    .object({
      v: z.literal(1).describe('Protocol version, always 1.'),
      build: z
        .string()
        .regex(/^(?:[A-Za-z0-9._-]{1,64}@[0-9a-f]{40}|\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/)
        .describe(
          'The build judged: name@40-hex commit (name up to 64 characters) or a release version such as 1.2.3.',
        ),
      verdict: z.enum(['pass', 'fail']).describe('The lab verdict on the build: pass or fail.'),
    })
    .describe('Body of a lab verdict; allowed only on a lab site outside production.'))();

export const LabVerdictAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      v: z.literal(1).describe('Protocol version, always 1.'),
      ok: z.literal(true).describe('Always true: the verdict was recorded.'),
      build: z.string().describe('The build the verdict was recorded for.'),
      verdict: z.enum(['pass', 'fail']).describe('The verdict recorded.'),
      at: z.string().describe('When the verdict was recorded, an ISO 8601 timestamp.'),
    })
    .describe('Answer of a recorded lab verdict.'))();
