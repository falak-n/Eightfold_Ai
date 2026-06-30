import type {
  CanonicalProfile,
  EducationEntry,
  ExperienceEntry,
  FieldValue,
  PartialProfile,
  ProvenanceEntry,
  SkillEntry,
} from "../types.js";
import { SOURCE_PRIORITY as PRIORITY } from "../types.js";
import { normalizeCountry } from "../normalize/formats.js";
import { canonicalizeSkill } from "../normalize/skills.js";

interface CandidateGroup {
  key: string;
  partials: PartialProfile[];
}

export function groupPartials(partials: PartialProfile[]): CandidateGroup[] {
  const groups: PartialProfile[][] = [];

  for (const partial of partials) {
    let matched = false;
    for (const group of groups) {
      if (partialsMatch(group[0], partial) || group.some((g) => partialsMatch(g, partial))) {
        group.push(partial);
        matched = true;
        break;
      }
    }
    if (!matched) groups.push([partial]);
  }

  return groups.map((items, i) => ({
    key: items[0].matchKeys.emails[0] ?? items[0].matchKeys.name ?? `group-${i}`,
    partials: items,
  }));
}

function partialsMatch(a: PartialProfile, b: PartialProfile): boolean {
  const emailOverlap = a.matchKeys.emails.some((e) => b.matchKeys.emails.includes(e));
  if (emailOverlap) return true;
  if (a.matchKeys.name && b.matchKeys.name && a.matchKeys.name === b.matchKeys.name) return true;
  return false;
}

export function mergePartials(partials: PartialProfile[], forcedId?: string): CanonicalProfile {
  const provenance: ProvenanceEntry[] = [];

  const pickScalar = <T>(field: keyof PartialProfile): T | null => {
    const candidates: FieldValue<T>[] = [];
    for (const p of partials) {
      const fv = p[field] as FieldValue<T> | undefined;
      if (fv) candidates.push(fv);
    }
    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      const pa = PRIORITY[a.source] ?? 0;
      const pb = PRIORITY[b.source] ?? 0;
      if (pb !== pa) return pb - pa;
      return b.confidence - a.confidence;
    });

    const winner = candidates[0];
    provenance.push({ field: String(field), source: winner.source, method: winner.method });
    return winner.value;
  };

  const candidate_id =
    forcedId ??
    pickScalar<string>("candidate_id") ??
    `gen-${hashKey(partials.map((p) => p.matchKeys.emails[0] ?? p.matchKeys.name ?? "").join("|"))}`;

  const emails = dedupeStrings(
    partials.flatMap((p) => p.emails?.value ?? []),
    provenance,
    "emails",
    "union_all_sources",
  );

  const phones = dedupeStrings(
    partials.flatMap((p) => p.phones?.value ?? []),
    provenance,
    "phones",
    "union_all_sources",
  );

  const rawLocation = pickScalar<{ city: string | null; region: string | null; country: string | null }>("location");
  const location = {
    city: rawLocation?.city ?? null,
    region: rawLocation?.region ?? null,
    country: normalizeCountry(rawLocation?.country ?? null),
  };

  const rawLinks = pickScalar<{ linkedin: string | null; github: string | null; portfolio: string | null; other: string[] }>("links");
  const links = {
    linkedin: rawLinks?.linkedin ?? null,
    github: rawLinks?.github ?? null,
    portfolio: rawLinks?.portfolio ?? null,
    other: rawLinks?.other ?? [],
  };

  const skills = mergeSkills(partials, provenance);
  const experience = mergeExperience(partials, provenance);
  const education = mergeEducation(partials, provenance);

  const fieldConfidences: number[] = [];

  const track = (field: keyof PartialProfile) => {
    for (const p of partials) {
      const fv = p[field] as FieldValue<unknown> | undefined;
      if (fv) fieldConfidences.push(fv.confidence);
    }
  };

  ["full_name", "headline", "years_experience", "location", "links"].forEach((f) => track(f as keyof PartialProfile));
  if (emails.length) fieldConfidences.push(0.9);
  if (phones.length) fieldConfidences.push(0.85);
  if (skills.length) fieldConfidences.push(average(skills.map((s) => s.confidence)));

  const overall_confidence =
    fieldConfidences.length > 0
      ? round(average(fieldConfidences))
      : 0;

  return {
    candidate_id,
    full_name: pickScalar<string>("full_name"),
    emails,
    phones,
    location,
    links,
    headline: pickScalar<string>("headline"),
    years_experience: pickScalar<number>("years_experience"),
    skills,
    experience,
    education,
    provenance,
    overall_confidence,
  };
}

function mergeSkills(partials: PartialProfile[], provenance: ProvenanceEntry[]): SkillEntry[] {
  const map = new Map<string, SkillEntry>();

  for (const p of partials) {
    const fv = p.skills;
    if (!fv) continue;
    for (const skill of fv.value) {
      const name = canonicalizeSkill(skill.name);
      if (!name) continue;
      const existing = map.get(name.toLowerCase());
      if (existing) {
        if (!existing.sources.includes(fv.source)) existing.sources.push(fv.source);
        existing.confidence = round(Math.min(1, Math.max(existing.confidence, fv.confidence) + 0.05));
      } else {
        map.set(name.toLowerCase(), {
          name,
          confidence: fv.confidence,
          sources: [fv.source],
        });
      }
    }
  }

  if (map.size > 0) {
    provenance.push({ field: "skills", source: "multi", method: "union_dedupe" });
  }

  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function mergeExperience(partials: PartialProfile[], provenance: ProvenanceEntry[]): ExperienceEntry[] {
  const bySource = partials
    .filter((p) => p.experience)
    .sort((a, b) => (PRIORITY[b.experience!.source] ?? 0) - (PRIORITY[a.experience!.source] ?? 0));

  if (bySource.length === 0) return [];

  const best = bySource[0].experience!;
  provenance.push({ field: "experience", source: best.source, method: "highest_priority_source_list" });

  const seen = new Set<string>();
  const merged: ExperienceEntry[] = [];

  for (const p of bySource) {
    for (const exp of p.experience!.value) {
      const key = `${exp.company.toLowerCase()}|${exp.title.toLowerCase()}|${exp.start ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({ ...exp });
    }
  }

  return merged;
}

function mergeEducation(partials: PartialProfile[], provenance: ProvenanceEntry[]): EducationEntry[] {
  const bySource = partials
    .filter((p) => p.education)
    .sort((a, b) => (PRIORITY[b.education!.source] ?? 0) - (PRIORITY[a.education!.source] ?? 0));

  if (bySource.length === 0) return [];

  provenance.push({
    field: "education",
    source: bySource[0].education!.source,
    method: "highest_priority_source_list",
  });

  const seen = new Set<string>();
  const merged: EducationEntry[] = [];

  for (const p of bySource) {
    for (const ed of p.education!.value) {
      const key = `${ed.institution.toLowerCase()}|${ed.degree ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({ ...ed });
    }
  }

  return merged;
}

function dedupeStrings(values: string[], provenance: ProvenanceEntry[], field: string, method: string): string[] {
  const unique = [...new Set(values)];
  if (unique.length > 0) provenance.push({ field, source: "multi", method });
  return unique;
}

function hashKey(input: string): string {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}

function average(nums: number[]): number {
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
