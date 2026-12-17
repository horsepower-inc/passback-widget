import { z } from 'zod';

// Members and invites of one account. A view never carries an invite token or its digest.

export const MEMBER_ROLES = ['owner', 'member'] as const;
export const MemberRole = z
  .enum(MEMBER_ROLES)
  .describe('Role of a member in the account: owner or member.');
export type MemberRole = z.infer<typeof MemberRole>;

export const MAX_MEMBERS_PER_ORG = 10;

// `pbi_` and 43 base64url characters: 32 random bytes.
export const INVITE_TOKEN_PATTERN = /^pbi_[A-Za-z0-9_-]{43}$/;

export const MemberView = z
  .strictObject({
    userId: z.string().describe('Id of the user.'),
    email: z.string().describe('Email address of the member.'),
    name: z.string().optional().describe('Display name; left out when the member has none.'),
    role: MemberRole.describe('Role of the member: owner or member.'),
    joinedAt: z.iso.datetime().describe('When the member joined, as an ISO 8601 date and time.'),
  })
  .describe('One member of the account.');
export type MemberView = z.infer<typeof MemberView>;

export const InviteView = z
  .strictObject({
    id: z.string().describe('Id of the invite.'),
    email: z.string().describe('Email address the invite was sent to.'),
    createdAt: z.iso.datetime().describe('When the invite was made, as an ISO 8601 date and time.'),
    expiresAt: z.iso
      .datetime()
      .describe('When the invite stops being valid, as an ISO 8601 date and time.'),
  })
  .describe('One open invite to the account; it never carries the invite token.');
export type InviteView = z.infer<typeof InviteView>;

export const MembersView = z
  .strictObject({
    members: z
      .array(MemberView)
      .max(MAX_MEMBERS_PER_ORG)
      .describe('Members of the account; at most 10.'),
    invites: z
      .array(InviteView)
      .max(MAX_MEMBERS_PER_ORG)
      .describe('Open invites to the account; at most 10.'),
  })
  .describe('Members and open invites of the account.');
export type MembersView = z.infer<typeof MembersView>;

// An address is stored in lower case.
export const InviteMember = z
  .strictObject({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email().max(254))
      .describe(
        'Email address to invite: a valid address of at most 254 characters, stored in lower case.',
      ),
  })
  .describe('Request to invite a person to the account by email address.');
export type InviteMember = z.infer<typeof InviteMember>;

export const AcceptInvite = z
  .strictObject({
    token: z
      .string()
      .regex(INVITE_TOKEN_PATTERN)
      .describe('Invite token: the prefix pbi_ and 43 URL-safe base64 characters.'),
  })
  .describe('Request to accept an invite with the token from the invite email.');
export type AcceptInvite = z.infer<typeof AcceptInvite>;

// Body of PATCH /v1/customer/me.
export const UpdateMyData = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .describe('New display name: 1 to 80 characters after trimming.'),
  })
  .describe('Change of the signed-in user’s own data.');
export type UpdateMyData = z.infer<typeof UpdateMyData>;
