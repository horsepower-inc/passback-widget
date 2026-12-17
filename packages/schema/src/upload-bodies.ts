import { z } from 'zod';

// Pure IIFEs so a bundle that imports another export drops them.
// The raw bodies of the screenshot upload and the voice transcription: not JSON, one binary
// payload each, so the OpenAPI document can reference a named component for them.
export const ScreenshotImage = /* @__PURE__ */ (() =>
  z
    .string()
    .meta({ format: 'binary' })
    .describe(
      'Raw body of a screenshot upload: the binary content of a PNG or WebP image (image/png, image/webp).',
    ))();

export const VoiceAudio = /* @__PURE__ */ (() =>
  z
    .string()
    .meta({ format: 'binary' })
    .describe(
      'Raw body of a voice transcription: the binary content of an audio recording (audio/webm, audio/ogg, audio/mp4).',
    ))();
