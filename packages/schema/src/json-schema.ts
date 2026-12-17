import { z } from 'zod';
import * as root from './index';

export type JsonSchemaDirection = 'input' | 'output';

export type JsonSchema = Record<string, unknown>;

const schemas = new Map<string, z.ZodType>(
  Object.entries(root as Record<string, unknown>).flatMap(([name, value]): [string, z.ZodType][] =>
    value instanceof z.ZodType ? [[name, value]] : [],
  ),
);

/** Names of the zod schemas the package root exports. */
export function jsonSchemaNames(): string[] {
  return [...schemas.keys()];
}

/**
 * The JSON Schema (OpenAPI 3.1 dialect, no `$schema` key) of a zod schema the
 * package root exports. `input` describes a request body, `output` a response.
 * A part zod cannot represent (transform, custom check) answers `{}`.
 */
export function jsonSchemaOf(name: string, direction: JsonSchemaDirection): JsonSchema {
  const schema = schemas.get(name);
  if (!schema) throw new Error(`Unknown schema name: ${name}`);
  return convert(schema, direction);
}

/** Converts one zod schema; zod descriptions become `description`. */
export function convert(schema: z.ZodType, direction: JsonSchemaDirection): JsonSchema {
  const answer = z.toJSONSchema(schema, {
    target: 'draft-2020-12',
    io: direction,
    unrepresentable: 'any',
  }) as JsonSchema;
  delete answer.$schema;
  return JSON.parse(JSON.stringify(answer)) as JsonSchema;
}
