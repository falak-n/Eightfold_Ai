import { z } from "zod";
import type { FieldConfig, OutputConfig } from "../types.js";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function validateProjectedOutput(
  output: Record<string, unknown>,
  config: OutputConfig,
): Record<string, unknown> {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const field of config.fields) {
    shape[field.path] = zodForField(field, config.on_missing ?? "null");
  }

  if (config.include_confidence === true || output.overall_confidence !== undefined) {
    shape.overall_confidence = z.number().min(0).max(1).optional();
  }

  if (config.include_provenance === true || output.provenance !== undefined) {
    shape.provenance = z
      .array(z.object({ field: z.string(), source: z.string(), method: z.string() }))
      .optional();
  }

  const schema = z.object(shape).passthrough();
  const result = schema.safeParse(output);

  if (!result.success) {
    throw new ValidationError(result.error.message);
  }

  return result.data as Record<string, unknown>;
}

function zodForField(field: FieldConfig, onMissing: string): z.ZodTypeAny {
  let base: z.ZodTypeAny;

  switch (field.type) {
    case "string":
      base = z.string();
      break;
    case "string[]":
      base = z.array(z.string());
      break;
    case "number":
      base = z.number();
      break;
    case "object":
      base = z.record(z.unknown());
      break;
    case "array":
      base = z.array(z.unknown());
      break;
    default:
      base = z.unknown();
  }

  if (field.required && onMissing !== "omit") {
    return base;
  }

  return base.nullable().optional();
}
