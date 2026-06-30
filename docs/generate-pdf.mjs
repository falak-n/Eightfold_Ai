import PDFDocument from "pdfkit";
import { createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = join(__dirname, "Falak Naaz_fnaaz1385@gmail.com_Eightfold.pdf");

const doc = new PDFDocument({ margin: 42, size: "LETTER" });
doc.pipe(createWriteStream(outPath));

doc.font("Helvetica-Bold").fontSize(14).text("Multi-Source Candidate Data Transformer", { align: "center" });
doc.moveDown(0.3);
doc.font("Helvetica").fontSize(9).fillColor("#444").text(
  "Falak Naaz · fnaaz1385@gmail.com · Eightfold Engineering Intern (Jul–Dec 2026)",
  { align: "center" },
);
doc.moveDown(0.6);
doc.fillColor("#000");

function section(heading, body) {
  doc.font("Helvetica-Bold").fontSize(9.5).text(heading);
  doc.moveDown(0.15);
  doc.font("Helvetica").fontSize(8.5).text(body, { lineGap: 1.5 });
  doc.moveDown(0.35);
}

section(
  "Problem",
  "Eightfold ingests candidate data from heterogeneous sources. Downstream systems need one canonical profile per person: normalized fields, deduplicated values, provenance, and confidence. Wrong-but-confident data is worse than honestly empty fields.",
);

section(
  "Pipeline",
  "1. Ingest — read CSV, ATS JSON, notes; IO/parse errors return empty partials (no crash). 2. Extract — adapters map foreign schemas to PartialProfile with {value, source, method, confidence}. 3. Normalize — emails (lowercase), phones (E.164), dates (YYYY-MM), countries (ISO-3166 alpha-2), skills (canonical aliases). 4. Group — match by normalized email; fallback to normalized name. 5. Merge — scalars: source priority then confidence; arrays: union + dedupe. 6. Score — overall_confidence = mean of populated field confidences. 7. Project — apply runtime OutputConfig (subset, remap, normalize, on_missing). 8. Validate — Zod check on projected JSON before return.",
);

section(
  "Canonical Schema & Formats",
  "candidate_id (string); phones (E.164, e.g. +14155550198); location.country (ISO alpha-2); experience dates (YYYY-MM); skills[].name (canonical, e.g. node → Node.js); provenance {field, source, method}; overall_confidence (0–1).",
);

section(
  "Merge & Confidence Policy",
  "Source priority: ats_json (3) > recruiter_csv (2) > recruiter_notes (1). Scalars: single winner by priority × confidence. Emails/phones: union across sources. Skills: union by canonical name; +0.05 when multi-source. Experience/education: highest-priority source first, dedupe by (company, title, start). Baselines: structured 0.85–0.98; notes regex 0.5–0.7.",
);

section(
  "Runtime Config (Projection + Validation)",
  "Engine builds full CanonicalProfile. Projection maps path/from, per-field normalize (E164, canonical), required + on_missing (null | omit | error), toggles include_confidence / include_provenance. Validation on projected output only — engine and consumer schema decoupled.",
);

section(
  "Edge Cases & Descope",
  "Missing source → skip silently. Malformed JSON/CSV → skip rows. Conflicting headline → ATS wins. Invalid phone → dropped. Notes without email/name → discarded. Descoped: live LinkedIn/GitHub API, PDF/DOCX resume parsing, fuzzy name matching. Stack: TypeScript, Node.js, Zod, libphonenumber-js, Vitest.",
);

doc.end();

console.log(`Created ${outPath}`);
