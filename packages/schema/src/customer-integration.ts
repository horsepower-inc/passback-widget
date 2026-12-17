import { z } from 'zod';

// prettier-ignore
export const CUSTOMER_TRACKERS = [
  'linear', 'plane', 'github', 'azure-devops', 'gitlab', 'trello', 'notion', 'asana', 'jira', 'clickup'] as const;
export const Tracker = z.enum(CUSTOMER_TRACKERS);
export type Tracker = z.infer<typeof Tracker>;

export const Credential = z.string().min(8).max(512).describe('8-512 characters.');
export type Credential = z.infer<typeof Credential>;

export const WorkspaceSlug = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/)
  .describe('1-64 of A-Za-z0-9_-.');
export type WorkspaceSlug = z.infer<typeof WorkspaceSlug>;

const PlaneAddressShape = /^https:\/\/[A-Za-z0-9.-]+\/?$/;
const HostLabel = /^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const LocalSuffix = /\.(local|localhost|internal|localdomain)$/i;

export function isPlaneHost(address: string): boolean {
  const labels = address.slice('https://'.length).replace(/\/$/, '').split('.');
  return (
    labels.length >= 2 &&
    labels.every((l) => HostLabel.test(l)) &&
    /[A-Za-z]/.test(labels[labels.length - 1] ?? '') &&
    !LocalSuffix.test(labels.join('.'))
  );
}

export const PlaneAddress = z
  .string()
  .max(253)
  .refine((v) => PlaneAddressShape.test(v) && isPlaneHost(v), { message: 'invalid address' })
  .describe('HTTPS host, max 253.');
export type PlaneAddress = z.infer<typeof PlaneAddress>;

export const GithubRepo = z
  .string()
  .max(140)
  .regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/)
  .describe('owner/name, max 140.');
export type GithubRepo = z.infer<typeof GithubRepo>;

export const ClickupListId = z
  .string()
  .regex(/^\d{1,20}$/)
  .describe('1-20 digits.');
export type ClickupListId = z.infer<typeof ClickupListId>;

export const GitlabProject = z
  .string()
  .max(255)
  .regex(/^(?:[0-9]+|[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+)$/)
  .describe('Id or path, max 255.');
export type GitlabProject = z.infer<typeof GitlabProject>;

export const JiraCloudId = z
  .string()
  .regex(/^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$/)
  .describe('UUID.');
export type JiraCloudId = z.infer<typeof JiraCloudId>;

export const JiraProjectKey = z
  .string()
  .regex(/^[A-Z][A-Z0-9_]{1,9}$/)
  .describe('Capital then 1-9 of A-Z0-9_.');
export type JiraProjectKey = z.infer<typeof JiraProjectKey>;

export const AsanaGid = z
  .string()
  .regex(/^\d{1,32}$/)
  .describe('1-32 digits.');
export type AsanaGid = z.infer<typeof AsanaGid>;

export const NotionDataSourceId = z
  .string()
  .regex(/^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})$/i)
  .describe('UUID with hyphens, or 32 hexadecimal characters without them.');
export type NotionDataSourceId = z.infer<typeof NotionDataSourceId>;

export const TrelloId = z
  .string()
  .regex(/^[0-9a-f]{24}$/)
  .describe('24 hex digits.');
export type TrelloId = z.infer<typeof TrelloId>;

export const AdoProjectId = z
  .string()
  .regex(/^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$/)
  .describe('UUID.');
export type AdoProjectId = z.infer<typeof AdoProjectId>;

export const AdoWorkItemType = z.enum(['Bug', 'Task']).describe('Bug or Task.');
export type AdoWorkItemType = z.infer<typeof AdoWorkItemType>;

export const GithubSink = z.literal('github-pr').describe('Sink.');
export type GithubSink = z.infer<typeof GithubSink>;

const kind = <T extends string>(t: T) => z.literal(t).describe('Tracker.');

export const TargetId = z.string().min(1).max(128).describe('1-128 characters.');

const PlaneUrl = PlaneAddress.optional().describe(
  'Plane address: an HTTPS host, max 253 characters.',
);
const GitlabUrl = PlaneAddress.optional().describe(
  'GitLab address: an HTTPS host, max 253 characters.',
);
const Intake = z.boolean().optional().describe('Intake.');
const ProjectId = TargetId.optional().describe('Project id.');

export const VerifyRequest = z
  .discriminatedUnion('tracker', [
    z.strictObject({
      tracker: kind('linear'),
      credential: Credential,
    }),
    z.strictObject({
      tracker: kind('plane'),
      credential: Credential,
      workspace: WorkspaceSlug,
      planeUrl: PlaneUrl,
    }),
    z.strictObject({
      tracker: kind('github'),
      credential: Credential,
      sink: GithubSink.optional(),
    }),
    z.strictObject({
      tracker: kind('jira'),
      credential: Credential,
    }),
    z.strictObject({
      tracker: kind('azure-devops'),
      credential: Credential,
      workspace: WorkspaceSlug,
    }),
    z.strictObject({
      tracker: kind('gitlab'),
      credential: Credential,
      gitlabUrl: GitlabUrl,
    }),
    z.strictObject({
      tracker: kind('trello'),
      credential: Credential,
    }),
    z.strictObject({
      tracker: kind('notion'),
      credential: Credential,
    }),
    z.strictObject({
      tracker: kind('asana'),
      credential: Credential,
    }),
    z.strictObject({
      tracker: kind('clickup'),
      credential: Credential,
    }),
  ])
  .describe('Verify.');
export type VerifyRequest = z.infer<typeof VerifyRequest>;

export const SaveIntegration = z
  .discriminatedUnion('tracker', [
    z.strictObject({
      tracker: kind('linear'),
      credential: Credential,
      project: TargetId,
      projectId: ProjectId,
    }),
    z.strictObject({
      tracker: kind('plane'),
      credential: Credential,
      workspace: WorkspaceSlug,
      planeUrl: PlaneUrl,
      project: TargetId,
      intake: Intake,
    }),
    z.strictObject({
      tracker: kind('github'),
      credential: Credential,
      project: GithubRepo,
      sink: GithubSink.optional(),
    }),
    z.strictObject({
      tracker: kind('jira'),
      credential: Credential,
      cloudId: JiraCloudId,
      project: JiraProjectKey,
    }),
    z.strictObject({
      tracker: kind('azure-devops'),
      credential: Credential,
      workspace: WorkspaceSlug,
      project: AdoProjectId,
      workItemType: AdoWorkItemType.optional(),
    }),
    z.strictObject({
      tracker: kind('gitlab'),
      credential: Credential,
      gitlabUrl: GitlabUrl,
      project: GitlabProject,
    }),
    z.strictObject({
      tracker: kind('trello'),
      credential: Credential,
      boardId: TrelloId,
      project: TrelloId,
    }),
    z.strictObject({
      tracker: kind('notion'),
      credential: Credential,
      project: NotionDataSourceId,
    }),
    z.strictObject({
      tracker: kind('asana'),
      credential: Credential,
      workspace: AsanaGid,
      project: AsanaGid,
    }),
    z.strictObject({
      tracker: kind('clickup'),
      credential: Credential,
      project: ClickupListId,
    }),
  ])
  .describe('Save.');
export type SaveIntegration = z.infer<typeof SaveIntegration>;

export const UpdateIntegration = z
  .discriminatedUnion('tracker', [
    z.strictObject({
      tracker: kind('linear'),
      project: TargetId,
      projectId: ProjectId,
    }),
    z.strictObject({
      tracker: kind('plane'),
      project: TargetId,
      intake: Intake,
    }),
    z.strictObject({ tracker: kind('github'), project: GithubRepo }),
    z.strictObject({
      tracker: kind('jira'),
      cloudId: JiraCloudId,
      project: JiraProjectKey,
    }),
    z.strictObject({
      tracker: kind('azure-devops'),
      project: AdoProjectId,
      workItemType: AdoWorkItemType.optional(),
    }),
    z.strictObject({
      tracker: kind('gitlab'),
      project: GitlabProject,
    }),
    z.strictObject({
      tracker: kind('trello'),
      boardId: TrelloId,
      project: TrelloId,
    }),
    z.strictObject({
      tracker: kind('notion'),
      project: NotionDataSourceId,
    }),
    z.strictObject({
      tracker: kind('asana'),
      workspace: AsanaGid,
      project: AsanaGid,
    }),
    z.strictObject({
      tracker: kind('clickup'),
      project: ClickupListId,
    }),
  ])
  .describe('Update.');
export type UpdateIntegration = z.infer<typeof UpdateIntegration>;
