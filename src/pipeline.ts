import { readFileSync } from "node:fs";
import { parseAtsJson } from "./adapters/ats.js";
import { parseRecruiterCsv } from "./adapters/csv.js";
import { parseRecruiterNotesDir } from "./adapters/notes.js";
import { groupPartials, mergePartials } from "./merge/merger.js";
import { projectProfile } from "./project/projector.js";
import { validateProjectedOutput } from "./project/validate.js";
import type { CanonicalProfile, OutputConfig, PartialProfile, PipelineInput } from "./types.js";
import { DEFAULT_OUTPUT_CONFIG } from "./types.js";

export interface PipelineResult {
  canonical: CanonicalProfile;
  projected: Record<string, unknown>;
}

export function loadOutputConfig(configPath?: string): OutputConfig {
  if (!configPath) return DEFAULT_OUTPUT_CONFIG;
  try {
    return JSON.parse(readFileSync(configPath, "utf-8")) as OutputConfig;
  } catch {
    return DEFAULT_OUTPUT_CONFIG;
  }
}

export function extractPartials(input: PipelineInput): PartialProfile[] {
  const partials: PartialProfile[] = [];

  if (input.csvPath) partials.push(...parseRecruiterCsv(input.csvPath));
  if (input.atsPath) partials.push(...parseAtsJson(input.atsPath));
  if (input.notesDir) partials.push(...parseRecruiterNotesDir(input.notesDir));

  return partials;
}

export function runPipeline(input: PipelineInput, config: OutputConfig = DEFAULT_OUTPUT_CONFIG): PipelineResult[] {
  const partials = extractPartials(input);

  if (partials.length === 0) {
    return [];
  }

  const groups = groupPartials(partials);
  const results: PipelineResult[] = [];

  for (const group of groups) {
    if (input.candidateId) {
      const hasId = group.partials.some((p) => p.candidate_id?.value === input.candidateId);
      if (!hasId && !group.key.includes(input.candidateId)) continue;
    }

    const canonical = mergePartials(group.partials, input.candidateId);
    const projected = projectProfile(canonical, config);
    const validated = validateProjectedOutput(projected, config);

    results.push({ canonical, projected: validated });
  }

  return results;
}

export function runPipelineForCandidate(
  input: PipelineInput,
  config: OutputConfig = DEFAULT_OUTPUT_CONFIG,
): PipelineResult | null {
  const results = runPipeline(input, config);
  if (results.length === 0) return null;
  if (input.candidateId) {
    return results.find((r) => r.canonical.candidate_id === input.candidateId) ?? results[0];
  }
  return results[0];
}
