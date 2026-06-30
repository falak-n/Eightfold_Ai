import type { CanonicalProfile, FieldConfig, OnMissingPolicy, OutputConfig } from "../types.js";
import { normalizePhone } from "../normalize/formats.js";
import { canonicalizeSkill } from "../normalize/skills.js";

export class ProjectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectionError";
  }
}

export function projectProfile(
  canonical: CanonicalProfile,
  config: OutputConfig,
): Record<string, unknown> {
  const onMissing: OnMissingPolicy = config.on_missing ?? "null";
  const output: Record<string, unknown> = {};

  for (const field of config.fields) {
    const sourcePath = field.from ?? field.path;
    let value = resolvePath(canonical, sourcePath);

    if (field.normalize === "E164" && typeof value === "string") {
      value = normalizePhone(value) ?? null;
    } else if (field.normalize === "canonical" && Array.isArray(value)) {
      value = value
        .map((v) => (typeof v === "string" ? canonicalizeSkill(v) : v))
        .filter(Boolean);
    }

    const missing = value === undefined || value === null;

    if (missing && field.required) {
      if (onMissing === "error") {
        throw new ProjectionError(`Required field missing: ${field.path}`);
      }
      if (onMissing === "omit") continue;
      output[field.path] = null;
      continue;
    }

    if (missing && onMissing === "omit") continue;
    if (missing) {
      output[field.path] = null;
      continue;
    }

    output[field.path] = value;
  }

  if (config.include_confidence !== false) {
    const inFields = config.fields.some((f) => f.path === "overall_confidence");
    if (inFields || config.include_confidence === true) {
      output.overall_confidence = canonical.overall_confidence;
    }
  }

  if (config.include_provenance === false) {
    delete output.provenance;
  }

  return output;
}

/** Resolve dot/bracket paths like emails[0], skills[].name */
export function resolvePath(obj: unknown, path: string): unknown {
  const arraySpread = path.match(/^(.+)\[\]\.(.+)$/);
  if (arraySpread) {
    const arr = resolvePath(obj, arraySpread[1]);
    if (!Array.isArray(arr)) return null;
    return arr.map((item) => resolvePath(item, arraySpread[2])).filter((v) => v != null);
  }

  const tokens = tokenizePath(path);
  let current: unknown = obj;

  for (const token of tokens) {
    if (current == null) return null;
    if (typeof token === "number") {
      if (!Array.isArray(current)) return null;
      current = current[token];
    } else {
      if (typeof current !== "object") return null;
      current = (current as Record<string, unknown>)[token];
    }
  }

  return current ?? null;
}

function tokenizePath(path: string): Array<string | number> {
  const tokens: Array<string | number> = [];
  const re = /([^.\[\]]+)|\[(\d+)\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(path)) !== null) {
    if (m[1]) tokens.push(m[1]);
    if (m[2]) tokens.push(parseInt(m[2], 10));
  }
  return tokens;
}
