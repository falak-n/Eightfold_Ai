# Technical Design — Multi-Source Candidate Data Transformer

**Author:** Falak Naaz · **Email:** fnaaz1385@gmail.com · **Assignment:** Eightfold Engineering Intern (Jul–Dec 2026)

## Problem
Eightfold ingests candidate data from heterogeneous sources. Downstream systems need one **canonical profile** per person: normalized fields, deduplicated values, provenance, and confidence scores. Wrong-but-confident data is worse than honestly empty fields.

## Pipeline

| Step | Responsibility |
|------|----------------|
| **1. Ingest** | Read CSV, ATS JSON, note files; catch IO/parse errors → empty partial (no crash). |
| **2. Extract** | Source adapters map foreign schemas to internal `PartialProfile` fragments with per-field `{ value, source, method, confidence }`. |
| **3. Normalize** | Emails (lowercase), phones (E.164), dates (`YYYY-MM`), countries (ISO-3166 alpha-2), skills (canonical alias map). |
| **4. Group** | Match partials by normalized email; fallback to normalized name. |
| **5. Merge** | Scalar fields: highest source priority, then confidence. Arrays: union + dedupe (emails, phones, skills). Lists (experience/education): prefer highest-priority source, append unique entries. |
| **6. Score** | Per-field confidence from extraction method; `overall_confidence` = mean of populated field confidences. |
| **7. Project** | Apply runtime `OutputConfig`: field subset, `from` path remapping, per-field normalize, `on_missing` policy. |
| **8. Validate** | Zod schema check on projected output before return. |

## Canonical schema & formats

- **candidate_id** — from ATS/CSV or deterministic hash of match keys
- **phones** — E.164 (`+14155550198`)
- **location.country** — ISO-3166 alpha-2 (`US`)
- **experience.start/end** — `YYYY-MM`; `null` = current/unknown
- **education.end_year** — integer year
- **skills[].name** — canonical (e.g. `node` → `Node.js`)
- **provenance** — `{ field, source, method }` for scalar winners and list merge methods
- **overall_confidence** — 0–1, rounded to 3 decimals

## Merge & confidence policy

**Source priority:** `ats_json (3) > recruiter_csv (2) > recruiter_notes (1)`

**Scalars** (name, headline, years_experience, location, links): pick single winner by priority × confidence.

**Emails/phones:** union all valid normalized values across sources.

**Skills:** union by canonical name; boost confidence (+0.05) when seen in multiple sources.

**Experience/education:** take ordered entries from highest-priority source first; dedupe by `(company, title, start)` / `(institution, degree)`.

**Confidence baselines:** direct structured field = 0.85–0.98; regex/keyword from notes = 0.5–0.7.

## Runtime config (projection + validation)

Internal engine always builds full `CanonicalProfile`. Projection layer:

- **`path`** — output field name
- **`from`** — canonical path (`emails[0]`, `skills[].name`)
- **`normalize`** — `E164`, `canonical`, or none
- **`required` + `on_missing`** — `null` | `omit` | `error`
- **`include_confidence` / `include_provenance`** — toggles metadata in output

Validation runs on projected JSON only, keeping engine and consumer schema decoupled.

## Edge cases

1. **Missing source file** — skip silently; other sources still produce profile.
2. **Malformed JSON/CSV row** — adapter returns `[]` or skips row; no throw.
3. **Conflicting headline** (CSV "Engineer at Acme" vs ATS "Senior Software Engineer") — ATS wins; provenance records source.
4. **Invalid phone** — dropped at normalize (not guessed); may leave phones array empty.
5. **Notes with no email/name** — partial discarded; won't create orphan profile.

## Deliberate descope (time pressure)

- Live LinkedIn/GitHub API (use fixtures or skip)
- PDF/DOCX resume parsing
- Fuzzy name matching / entity resolution across typos
- Per-skill confidence in custom projected `string[]` skills output

## Stack

TypeScript, Node.js, Zod, libphonenumber-js, csv-parse, Vitest.
