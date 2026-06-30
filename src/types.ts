/** Internal extracted fragment from a single source before merge. */
export interface FieldValue<T> {
  value: T;
  source: string;
  method: string;
  confidence: number;
}

export interface PartialExperience {
  company: string;
  title: string;
  start: string | null;
  end: string | null;
  summary: string | null;
}

export interface PartialEducation {
  institution: string;
  degree: string | null;
  field: string | null;
  end_year: number | null;
}

export interface PartialSkill {
  name: string;
}

export interface PartialProfile {
  matchKeys: {
    emails: string[];
    name: string | null;
  };
  candidate_id?: FieldValue<string>;
  full_name?: FieldValue<string>;
  emails?: FieldValue<string[]>;
  phones?: FieldValue<string[]>;
  location?: FieldValue<{ city: string | null; region: string | null; country: string | null }>;
  links?: FieldValue<{ linkedin: string | null; github: string | null; portfolio: string | null; other: string[] }>;
  headline?: FieldValue<string>;
  years_experience?: FieldValue<number>;
  skills?: FieldValue<PartialSkill[]>;
  experience?: FieldValue<PartialExperience[]>;
  education?: FieldValue<PartialEducation[]>;
}

export interface SkillEntry {
  name: string;
  confidence: number;
  sources: string[];
}

export interface ExperienceEntry {
  company: string;
  title: string;
  start: string | null;
  end: string | null;
  summary: string | null;
}

export interface EducationEntry {
  institution: string;
  degree: string | null;
  field: string | null;
  end_year: number | null;
}

export interface ProvenanceEntry {
  field: string;
  source: string;
  method: string;
}

export interface CanonicalProfile {
  candidate_id: string;
  full_name: string | null;
  emails: string[];
  phones: string[];
  location: { city: string | null; region: string | null; country: string | null };
  links: { linkedin: string | null; github: string | null; portfolio: string | null; other: string[] };
  headline: string | null;
  years_experience: number | null;
  skills: SkillEntry[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  provenance: ProvenanceEntry[];
  overall_confidence: number;
}

export type OnMissingPolicy = "null" | "omit" | "error";

export interface FieldConfig {
  path: string;
  from?: string;
  type: "string" | "string[]" | "number" | "object" | "array";
  required?: boolean;
  normalize?: "E164" | "canonical" | "none";
}

export interface OutputConfig {
  fields: FieldConfig[];
  include_confidence?: boolean;
  include_provenance?: boolean;
  on_missing?: OnMissingPolicy;
}

export interface PipelineInput {
  csvPath?: string;
  atsPath?: string;
  notesDir?: string;
  candidateId?: string;
}

export const SOURCE_PRIORITY: Record<string, number> = {
  ats_json: 3,
  recruiter_csv: 2,
  recruiter_notes: 1,
};

export const DEFAULT_OUTPUT_CONFIG: OutputConfig = {
  fields: [
    { path: "candidate_id", type: "string" },
    { path: "full_name", type: "string" },
    { path: "emails", type: "string[]" },
    { path: "phones", type: "string[]" },
    { path: "location", type: "object" },
    { path: "links", type: "object" },
    { path: "headline", type: "string" },
    { path: "years_experience", type: "number" },
    { path: "skills", type: "array" },
    { path: "experience", type: "array" },
    { path: "education", type: "array" },
    { path: "provenance", type: "array" },
    { path: "overall_confidence", type: "number" },
  ],
  include_confidence: true,
  include_provenance: true,
  on_missing: "null",
};
