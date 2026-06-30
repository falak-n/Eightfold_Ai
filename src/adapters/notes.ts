import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { PartialExperience, PartialProfile } from "../types.js";
import {
  normalizeEmail,
  normalizeMatchKeyEmail,
  normalizeMatchKeyName,
  normalizeMonth,
  normalizeName,
  normalizePhone,
  normalizeYear,
} from "../normalize/formats.js";
import { extractSkillsFromText } from "../normalize/skills.js";

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_RE = /(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}\b/g;
const YEARS_EXP_RE = /(\d+(?:\.\d+)?)\s*(?:\+?\s*)?years?\s+(?:of\s+)?experience/i;
const LINKEDIN_RE = /https?:\/\/(?:www\.)?linkedin\.com\/in\/[\w-]+/i;
const GITHUB_RE = /https?:\/\/(?:www\.)?github\.com\/[\w-]+/i;

export function parseRecruiterNotesDir(dirPath: string): PartialProfile[] {
  let files: string[];
  try {
    files = readdirSync(dirPath).filter((f) => f.endsWith(".txt"));
  } catch {
    return [];
  }

  return files
    .map((file) => {
      try {
        return parseNoteContent(readFileSync(join(dirPath, file), "utf-8"));
      } catch {
        return null;
      }
    })
    .filter(Boolean) as PartialProfile[];
}

export function parseNoteContent(content: string): PartialProfile | null {
  if (!content.trim()) return null;

  const emails = [...content.matchAll(EMAIL_RE)]
    .map((m) => normalizeEmail(m[0]))
    .filter((e): e is string => e != null);

  const name = extractName(content);
  const matchEmails = [...new Set(emails.map(normalizeMatchKeyEmail))];

  if (matchEmails.length === 0 && !name) return null;

  const profile: PartialProfile = {
    matchKeys: {
      emails: matchEmails,
      name: name ? normalizeMatchKeyName(name) : null,
    },
  };

  if (name) {
    profile.full_name = {
      value: name,
      source: "recruiter_notes",
      method: "regex_name_line",
      confidence: 0.65,
    };
  }

  if (emails.length > 0) {
    profile.emails = {
      value: [...new Set(emails)],
      source: "recruiter_notes",
      method: "regex_email",
      confidence: 0.7,
    };
  }

  const phones = [...content.matchAll(PHONE_RE)]
    .map((m) => normalizePhone(m[0]))
    .filter((p): p is string => p != null);

  if (phones.length > 0) {
    profile.phones = {
      value: [...new Set(phones)],
      source: "recruiter_notes",
      method: "regex_phone",
      confidence: 0.6,
    };
  }

  const yearsMatch = content.match(YEARS_EXP_RE);
  if (yearsMatch) {
    profile.years_experience = {
      value: parseFloat(yearsMatch[1]),
      source: "recruiter_notes",
      method: "regex_years",
      confidence: 0.55,
    };
  }

  const linkedin = content.match(LINKEDIN_RE)?.[0] ?? null;
  const github = content.match(GITHUB_RE)?.[0] ?? null;
  if (linkedin || github) {
    profile.links = {
      value: { linkedin, github, portfolio: null, other: [] },
      source: "recruiter_notes",
      method: "regex_url",
      confidence: 0.75,
    };
  }

  const headline = extractHeadline(content);
  if (headline) {
    profile.headline = {
      value: headline,
      source: "recruiter_notes",
      method: "regex_headline",
      confidence: 0.6,
    };
  }

  const skills = extractSkillsFromText(content).map((skillName) => ({ name: skillName }));
  if (skills.length > 0) {
    profile.skills = {
      value: skills,
      source: "recruiter_notes",
      method: "keyword_extraction",
      confidence: 0.55,
    };
  }

  const experience = extractExperience(content);
  if (experience.length > 0) {
    profile.experience = {
      value: experience,
      source: "recruiter_notes",
      method: "regex_experience",
      confidence: 0.5,
    };
  }

  const education = extractEducation(content);
  if (education.length > 0) {
    profile.education = {
      value: education,
      source: "recruiter_notes",
      method: "regex_education",
      confidence: 0.5,
    };
  }

  return profile;
}

function extractName(text: string): string | null {
  const nameLine = text.match(/^Name:\s*(.+)$/im)?.[1];
  if (nameLine) return normalizeName(nameLine);
  const candidateLine = text.match(/^Candidate:\s*(.+)$/im)?.[1];
  if (candidateLine) return normalizeName(candidateLine);
  return null;
}

function extractHeadline(text: string): string | null {
  const line = text.match(/^(?:Headline|Title|Role):\s*(.+)$/im)?.[1];
  return line?.trim() ?? null;
}

function extractExperience(text: string): PartialExperience[] {
  const entries: PartialExperience[] = [];
  const blockRe = /(?:Experience|Work):\s*\n([\s\S]*?)(?:\n(?:Education|Skills|Notes):|$)/i;
  const block = text.match(blockRe)?.[1];
  if (!block) return entries;

  for (const line of block.split("\n")) {
    const m = line.match(/^[-*•]?\s*(.+?)\s+(?:at|@)\s+(.+?)(?:\s+\((\d{4}(?:-\d{2})?)\s*[-–—]\s*(\d{4}(?:-\d{2})?|present|current)?\))?$/i);
    if (m) {
      entries.push({
        title: m[1].trim(),
        company: m[2].trim(),
        start: normalizeMonth(m[3]),
        end: m[4] && !/present|current/i.test(m[4]) ? normalizeMonth(m[4]) : null,
        summary: null,
      });
    }
  }
  return entries;
}

function extractEducation(text: string): Array<{ institution: string; degree: string | null; field: string | null; end_year: number | null }> {
  const entries: Array<{ institution: string; degree: string | null; field: string | null; end_year: number | null }> = [];
  const blockRe = /Education:\s*\n([\s\S]*?)(?:\n(?:Skills|Notes|Experience):|$)/i;
  const block = text.match(blockRe)?.[1];
  if (!block) return entries;

  for (const line of block.split("\n")) {
    const m = line.match(/^[-*•]?\s*(.+?),\s*(.+?)(?:,\s*(\d{4}))?$/);
    if (m) {
      entries.push({
        degree: m[1].trim(),
        institution: m[2].trim(),
        field: null,
        end_year: normalizeYear(m[3]),
      });
    }
  }
  return entries;
}
