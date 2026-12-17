import { describe, expect, it } from 'vitest';
import { jsonSchemaNames, jsonSchemaOf } from './json-schema';

describe('upload body schemas', () => {
  it('publishes the screenshot and voice upload bodies as binary components', () => {
    for (const name of ['ScreenshotImage', 'VoiceAudio']) {
      expect(jsonSchemaNames()).toContain(name);
      for (const direction of ['input', 'output'] as const) {
        const js = jsonSchemaOf(name, direction);
        expect(js.type).toBe('string');
        expect(js.format).toBe('binary');
      }
    }
  });

  it('describes every upload body schema with the media types it accepts', () => {
    const shot = jsonSchemaOf('ScreenshotImage', 'input').description as string;
    expect(shot).toContain('image/png');
    expect(shot).toContain('image/webp');
    const voice = jsonSchemaOf('VoiceAudio', 'input').description as string;
    for (const t of ['audio/webm', 'audio/ogg', 'audio/mp4']) expect(voice).toContain(t);
  });
});
