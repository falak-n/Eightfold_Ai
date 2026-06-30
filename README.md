# Multi-Source Candidate Data Transformer

**Repository:** https://github.com/falak-n/Eightfold

TypeScript pipeline that ingests messy candidate data from multiple sources, merges it into one canonical profile, and projects to a configurable output schema.

## Sources implemented

| Source | Type | Adapter |
|--------|------|---------|
| Recruiter CSV | Structured | `src/adapters/csv.ts` |
| ATS JSON | Structured (semi) | `src/adapters/ats.ts` |
| Recruiter notes (.txt) | Unstructured | `src/adapters/notes.ts` |

## Pipeline

```
ingest → extract → normalize → merge → confidence/provenance → project → validate
```

## Prerequisites

- Node.js 18+

## Setup

```bash
npm install
npm run build
```

## Run (CLI)

**Default schema** — all sample inputs, write combined output:

```bash
npm run transform -- \
  --csv sample_inputs/recruiter.csv \
  --ats sample_inputs/ats.json \
  --notes sample_inputs/notes \
  --out output/default_profiles.json
```

**Single candidate:**

```bash
npm run transform -- \
  --csv sample_inputs/recruiter.csv \
  --ats sample_inputs/ats.json \
  --notes sample_inputs/notes \
  --candidate CAND-001 \
  --out output/cand_001_default.json
```

**Custom projection config:**

```bash
npm run transform -- \
  --csv sample_inputs/recruiter.csv \
  --ats sample_inputs/ats.json \
  --notes sample_inputs/notes \
  --candidate CAND-001 \
  --config configs/custom.json \
  --out output/cand_001_custom.json
```

## Tests

```bash
npm test
```

## Design document

- **Submission PDF:** `docs/Falak Naaz_fnaaz1385@gmail.com_Eightfold.pdf`
- **Source markdown:** `docs/design.md`
- Regenerate PDF: `node docs/generate-pdf.mjs`

## Assumptions & descoped items

- **Matching key:** primary = normalized email; fallback = normalized full name.
- **Conflict resolution:** ATS JSON > Recruiter CSV > Recruiter notes (by source priority, then confidence).
- **Phones:** E.164 via `libphonenumber-js` (default country US when ambiguous).
- **Skills:** alias dictionary + title-case for unknowns; never invented.
- **Notes parsing:** deterministic regex/keyword extraction (no LLM).
- **Descoped:** live LinkedIn/GitHub API calls, PDF/DOCX resume parsing, batch CLI for thousands of files (engine is stateless and reusable for batch).

## Demo video outline (~2 min)

1. `npm install && npm run build`
2. Run default output command; open `output/default_profiles.json`
3. Run custom config command; show remapped fields (`primary_email`, `phone`, `skills`)
4. Explain: canonical vs projection layer separation
5. Edge case: empty/malformed source returns partial profile without crashing (`npm test`)
