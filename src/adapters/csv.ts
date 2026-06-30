import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import type { PartialProfile } from "../types.js";
import {
  normalizeEmail,
  normalizeMatchKeyEmail,
  normalizeMatchKeyName,
  normalizeName,
  normalizePhone,
} from "../normalize/formats.js";

interface CsvRow {
  candidate_id?: string;
  name?: string;
  email?: string;
  phone?: string;
  current_company?: string;
  title?: string;
  location?: string;
}

export function parseRecruiterCsv(filePath: string): PartialProfile[] {
  let content: string;
  try {
    content = readFileSync(filePath, "utf-8");
  } catch {
    return [];
  }

  let rows: CsvRow[];
  try {
    rows = parse(content, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    }) as CsvRow[];
  } catch {
    return [];
  }

  const profiles: PartialProfile[] = [];

  for (const row of rows) {
    const email = row.email ? normalizeEmail(row.email) : null;
    const name = row.name ? normalizeName(row.name) : null;
    const phone = row.phone ? normalizePhone(row.phone) : null;

    const profile: PartialProfile = {
      matchKeys: {
        emails: email ? [normalizeMatchKeyEmail(email)] : [],
        name: name ? normalizeMatchKeyName(name) : null,
      },
    };

    if (row.candidate_id?.trim()) {
      profile.candidate_id = {
        value: row.candidate_id.trim(),
        source: "recruiter_csv",
        method: "direct_field",
        confidence: 0.95,
      };
    }

    if (name) {
      profile.full_name = {
        value: name,
        source: "recruiter_csv",
        method: "direct_field",
        confidence: 0.9,
      };
    }

    if (email) {
      profile.emails = {
        value: [email],
        source: "recruiter_csv",
        method: "direct_field",
        confidence: 0.95,
      };
    }

    if (phone) {
      profile.phones = {
        value: [phone],
        source: "recruiter_csv",
        method: "direct_field",
        confidence: 0.85,
      };
    }

    if (row.title?.trim() || row.current_company?.trim()) {
      profile.headline = {
        value: [row.title?.trim(), row.current_company?.trim()].filter(Boolean).join(" at "),
        source: "recruiter_csv",
        method: "derived_headline",
        confidence: 0.75,
      };
      profile.experience = {
        value: [
          {
            company: row.current_company?.trim() ?? "",
            title: row.title?.trim() ?? "",
            start: null,
            end: null,
            summary: null,
          },
        ],
        source: "recruiter_csv",
        method: "direct_field",
        confidence: 0.8,
      };
    }

    if (row.location?.trim()) {
      const parts = row.location.split(",").map((p) => p.trim());
      profile.location = {
        value: {
          city: parts[0] ?? null,
          region: parts[1] ?? null,
          country: parts[2] ?? null,
        },
        source: "recruiter_csv",
        method: "direct_field",
        confidence: 0.7,
      };
    }

    profiles.push(profile);
  }

  return profiles;
}
