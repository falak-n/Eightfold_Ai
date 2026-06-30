import { readFileSync } from "node:fs";
import type { PartialExperience, PartialProfile } from "../types.js";
import {
  normalizeCountry,
  normalizeEmail,
  normalizeMatchKeyEmail,
  normalizeMatchKeyName,
  normalizeMonth,
  normalizeName,
  normalizePhone,
  normalizeYear,
} from "../normalize/formats.js";
import { canonicalizeSkill } from "../normalize/skills.js";

interface AtsCandidate {
  applicant_id?: string;
  contact?: {
    fullName?: string;
    emailAddress?: string;
    mobile?: string;
    linkedIn?: string;
    github?: string;
  };
  summary?: {
    professionalTitle?: string;
    totalYears?: number | string;
  };
  workHistory?: Array<{
    employer?: string;
    role?: string;
    startDate?: string;
    endDate?: string;
    description?: string;
  }>;
  educationHistory?: Array<{
    school?: string;
    degreeType?: string;
    major?: string;
    graduationYear?: number | string;
  }>;
  skillsList?: string[];
  address?: {
    city?: string;
    state?: string;
    country?: string;
  };
}

interface AtsPayload {
  candidates?: AtsCandidate[];
}

export function parseAtsJson(filePath: string): PartialProfile[] {
  let content: string;
  try {
    content = readFileSync(filePath, "utf-8");
  } catch {
    return [];
  }

  let payload: AtsPayload;
  try {
    payload = JSON.parse(content) as AtsPayload;
  } catch {
    return [];
  }

  if (!Array.isArray(payload.candidates)) return [];

  return payload.candidates.map((c) => mapAtsCandidate(c)).filter(Boolean) as PartialProfile[];
}

function mapAtsCandidate(c: AtsCandidate): PartialProfile | null {
  const email = c.contact?.emailAddress ? normalizeEmail(c.contact.emailAddress) : null;
  const name = c.contact?.fullName ? normalizeName(c.contact.fullName) : null;

  if (!email && !name) return null;

  const profile: PartialProfile = {
    matchKeys: {
      emails: email ? [normalizeMatchKeyEmail(email)] : [],
      name: name ? normalizeMatchKeyName(name) : null,
    },
  };

  if (c.applicant_id?.trim()) {
    profile.candidate_id = {
      value: c.applicant_id.trim(),
      source: "ats_json",
      method: "direct_field",
      confidence: 0.98,
    };
  }

  if (name) {
    profile.full_name = {
      value: name,
      source: "ats_json",
      method: "direct_field",
      confidence: 0.95,
    };
  }

  if (email) {
    profile.emails = {
      value: [email],
      source: "ats_json",
      method: "direct_field",
      confidence: 0.98,
    };
  }

  const phone = c.contact?.mobile ? normalizePhone(c.contact.mobile) : null;
  if (phone) {
    profile.phones = {
      value: [phone],
      source: "ats_json",
      method: "direct_field",
      confidence: 0.9,
    };
  }

  if (c.contact?.linkedIn || c.contact?.github) {
    profile.links = {
      value: {
        linkedin: c.contact.linkedIn?.trim() ?? null,
        github: c.contact.github?.trim() ?? null,
        portfolio: null,
        other: [],
      },
      source: "ats_json",
      method: "direct_field",
      confidence: 0.95,
    };
  }

  if (c.summary?.professionalTitle) {
    profile.headline = {
      value: c.summary.professionalTitle.trim(),
      source: "ats_json",
      method: "direct_field",
      confidence: 0.9,
    };
  }

  if (c.summary?.totalYears != null) {
    const years = typeof c.summary.totalYears === "number"
      ? c.summary.totalYears
      : parseFloat(String(c.summary.totalYears));
    if (Number.isFinite(years)) {
      profile.years_experience = {
        value: years,
        source: "ats_json",
        method: "direct_field",
        confidence: 0.85,
      };
    }
  }

  if (c.address) {
    profile.location = {
      value: {
        city: c.address.city?.trim() ?? null,
        region: c.address.state?.trim() ?? null,
        country: normalizeCountry(c.address.country),
      },
      source: "ats_json",
      method: "direct_field",
      confidence: 0.85,
    };
  }

  if (Array.isArray(c.workHistory) && c.workHistory.length > 0) {
    const experience: PartialExperience[] = c.workHistory
      .map((w) => ({
        company: w.employer?.trim() ?? "",
        title: w.role?.trim() ?? "",
        start: normalizeMonth(w.startDate),
        end: normalizeMonth(w.endDate),
        summary: w.description?.trim() ?? null,
      }))
      .filter((e) => e.company || e.title);

    if (experience.length > 0) {
      profile.experience = {
        value: experience,
        source: "ats_json",
        method: "direct_field",
        confidence: 0.9,
      };
    }
  }

  if (Array.isArray(c.educationHistory) && c.educationHistory.length > 0) {
    profile.education = {
      value: c.educationHistory.map((e) => ({
        institution: e.school?.trim() ?? "",
        degree: e.degreeType?.trim() ?? null,
        field: e.major?.trim() ?? null,
        end_year: normalizeYear(e.graduationYear),
      })),
      source: "ats_json",
      method: "direct_field",
      confidence: 0.88,
    };
  }

  if (Array.isArray(c.skillsList) && c.skillsList.length > 0) {
    const skills = c.skillsList
      .map((s) => canonicalizeSkill(s))
      .filter((s): s is string => s != null)
      .map((name) => ({ name }));

    if (skills.length > 0) {
      profile.skills = {
        value: skills,
        source: "ats_json",
        method: "direct_field",
        confidence: 0.88,
      };
    }
  }

  return profile;
}
