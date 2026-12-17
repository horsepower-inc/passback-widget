import { z } from 'zod';

// Each schema is a pure IIFE so a bundle that imports another export drops it.

// The answer of POST /auth/logout in auth.controller.ts.
export const LogoutAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      redirect: z
        .string()
        .describe(
          'The address to send the browser to: the identity provider end-session address, or the configured post-logout address.',
        ),
    })
    .describe('The answer of a logout: where to send the browser next.'))();

// The answer of PATCH /v1/customer/me in me.controller.ts.
export const UpdateMyDataAnswer = /* @__PURE__ */ (() =>
  z
    .object({
      user: z
        .object({
          id: z.string().describe('The id of the signed-in user.'),
          email: z.string().describe('The email address of the signed-in user.'),
          name: z
            .string()
            .optional()
            .describe('The new display name, 1 to 80 characters after trimming.'),
        })
        .describe('The signed-in user after the change.'),
    })
    .describe('The answer of a personal data update: the user as it stands now.'))();

// The body of POST /v1/auth/device in device.controller.ts.
export const DeviceLoginStartRequest = /* @__PURE__ */ (() =>
  z
    .object({
      name: z
        .string()
        .trim()
        .pipe(z.string().min(1).max(80))
        .describe(
          'The device name shown at approval and kept on the token: 1 to 80 characters after trimming; surrounding whitespace is removed before the length is checked.',
        ),
    })
    .describe('The start of a command-line device login: the name of the device.'))();

// The answer of POST /v1/auth/device in device.controller.ts.
export const DeviceLoginStarted = /* @__PURE__ */ (() =>
  z
    .object({
      deviceCode: z
        .string()
        .describe(
          'The secret the command line polls with; 1 to 200 characters, never shown to the person.',
        ),
      userCode: z
        .string()
        .describe(
          'The code the person types at the verification address: eight consonants as XXXX-XXXX.',
        ),
      verificationUri: z
        .string()
        .describe('The dashboard address where the person approves the sign-in.'),
      expiresIn: z.number().describe('Seconds until the login expires; 600 today.'),
      interval: z.number().describe('Seconds the command line waits between polls; 5 today.'),
    })
    .describe('The answer of a device login start: the codes and the polling rhythm.'))();

// The body of POST /v1/auth/device/token in device.controller.ts.
export const DeviceTokenRequest = /* @__PURE__ */ (() =>
  z
    .object({
      deviceCode: z
        .string()
        .min(1)
        .max(200)
        .describe('The device code the login start answered: 1 to 200 characters.'),
    })
    .describe('The poll of a device login: the device code.'))();

// The answer of POST /v1/auth/device/token in device.controller.ts.
export const DeviceAccessToken = /* @__PURE__ */ (() =>
  z
    .object({
      accessToken: z.string().describe('The bearer secret of the new access token; shown once.'),
    })
    .describe('The answer of an approved device login: the access token.'))();

// The answer of GET /v1/customer/device in device-approval.controller.ts.
export const DeviceApprovalLookup = /* @__PURE__ */ (() =>
  z
    .object({
      userCode: z.string().describe('The user code in its normalised form XXXX-XXXX.'),
      name: z.string().describe('The device name given at the login start, 1 to 80 characters.'),
      expiresAt: z.string().describe('When the pending login expires, an ISO 8601 date and time.'),
    })
    .describe('The pending device login a user code names.'))();

// The body of POST /v1/customer/device/approve and /deny in device-approval.controller.ts.
export const DeviceDecisionRequest = /* @__PURE__ */ (() =>
  z
    .object({
      userCode: z
        .string()
        .regex(/^(?:[\s-]*[BCDFGHJKLMNPQRSTVWXZbcdfghjklmnpqrstvwxz]){8}[\s-]*$/)
        .describe(
          'The user code to decide: all hyphens and whitespace are removed and case is ignored, then exactly eight letters of BCDFGHJKLMNPQRSTVWXZ must remain; any other string is refused.',
        ),
    })
    .describe('The approval or denial of a device login: the user code.'))();

// One item of GET /v1/customer/tokens in access-tokens.controller.ts.
export const AccessTokenView = /* @__PURE__ */ (() =>
  z
    .object({
      id: z.string().describe('The id of the access token.'),
      name: z.string().describe('The device name the token was issued to, 1 to 80 characters.'),
      createdAt: z.string().describe('When the token was issued, an ISO 8601 date and time.'),
      lastUsedAt: z
        .string()
        .nullable()
        .describe(
          'When the token last signed a request, an ISO 8601 date and time; null if never.',
        ),
      current: z.boolean().describe('Whether this is the token the request itself used.'),
    })
    .describe('An access token of the signed-in user, without its secret.'))();

// The answer of GET /v1/customer/tokens in access-tokens.controller.ts.
export const AccessTokenList = /* @__PURE__ */ (() =>
  z.array(AccessTokenView).describe('The access tokens of the signed-in user, oldest first.'))();
