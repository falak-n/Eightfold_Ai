import { describe, expect, it } from "vitest";
import { parseNoteContent } from "../src/adapters/notes.js";
import { normalizeMonth, normalizePhone } from "../src/normalize/formats.js";
import { canonicalizeSkill } from "../src/normalize/skills.js";
import { mergePartials } from "../src/merge/merger.js";
import { projectProfile, resolvePath } from "../src/project/projector.js";
import { runPipeline } from "../src/pipeline.js";
import type { PartialProfile } from "../src/types.js";
import { DEFAULT_OUTPUT_CONFIG } from "../src/types.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");

describe("normalize", () => {
  it("formats US phone to E.164", () => {
    expect(normalizePhone("(415) 555-0198")).toBe("+14155550198");
  });

  it("canonicalizes skill aliases", () => {
    expect(canonicalizeSkill("node")).toBe("Node.js");
    expect(canonicalizeSkill("typescript")).toBe("TypeScript");
  });

  it("normalizes dates to YYYY-MM", () => {
    expect(normalizeMonth("03/2022")).toBe("2022-03");
    expect(normalizeMonth("2021-03")).toBe("2021-03");
    expect(normalizeMonth("present")).toBeNull();
  });
});

describe("notes adapter edge cases", () => {
  it("returns null for empty notes without crashing", () => {
    expect(parseNoteContent("")).toBeNull();
    expect(parseNoteContent("   \n  ")).toBeNull();
  });

  it("extracts email from free text", () => {
    const profile = parseNoteContent("Reach them at test.user@example.com");
    expect(profile?.matchKeys.emails).toContain("test.user@example.com");
  });
});

describe("merge conflict resolution", () => {
  it("prefers ATS headline over CSV derived headline", () => {
    const csvPartial: PartialProfile = {
      matchKeys: { emails: ["alex@test.com"], name: "alex test" },
      headline: {
        value: "Software Engineer at Acme",
        source: "recruiter_csv",
        method: "derived_headline",
        confidence: 0.75,
      },
    };
    const atsPartial: PartialProfile = {
      matchKeys: { emails: ["alex@test.com"], name: "alex test" },
      headline: {
        value: "Senior Software Engineer",
        source: "ats_json",
        method: "direct_field",
        confidence: 0.9,
      },
    };

    const merged = mergePartials([csvPartial, atsPartial]);
    expect(merged.headline).toBe("Senior Software Engineer");
    expect(merged.provenance.some((p) => p.field === "headline" && p.source === "ats_json")).toBe(true);
  });
});

describe("projection", () => {
  it("resolves array spread paths", () => {
    const obj = { skills: [{ name: "Go" }, { name: "Rust" }] };
    expect(resolvePath(obj, "skills[].name")).toEqual(["Go", "Rust"]);
    expect(resolvePath(obj, "emails[0]")).toBeNull();
  });

  it("applies custom config remapping", () => {
    const config = JSON.parse(
      readFileSync(join(ROOT, "configs/custom.json"), "utf-8"),
    );
    const results = runPipeline(
      {
        csvPath: join(ROOT, "sample_inputs/recruiter.csv"),
        atsPath: join(ROOT, "sample_inputs/ats.json"),
        notesDir: join(ROOT, "sample_inputs/notes"),
        candidateId: "CAND-001",
      },
      config,
    );
    const out = results[0].projected;
    expect(out.full_name).toBe("Alex Rivera");
    expect(out.primary_email).toBe("alex.rivera@email.com");
    expect(out.phone).toBe("+14155550198");
    expect(out.skills).toContain("JavaScript");
    expect(out.provenance).toBeUndefined();
  });
});

describe("pipeline integration", () => {
  it("produces default schema output for sample inputs", () => {
    const results = runPipeline(
      {
        csvPath: join(ROOT, "sample_inputs/recruiter.csv"),
        atsPath: join(ROOT, "sample_inputs/ats.json"),
        notesDir: join(ROOT, "sample_inputs/notes"),
      },
      DEFAULT_OUTPUT_CONFIG,
    );

    expect(results.length).toBe(2);

    const alex = results.find((r) => r.canonical.candidate_id === "CAND-001");
    expect(alex).toBeDefined();
    expect(alex!.canonical.phones[0]).toBe("+14155550198");
    expect(alex!.canonical.skills.some((s) => s.name === "Node.js")).toBe(true);
    expect(alex!.canonical.provenance.length).toBeGreaterThan(0);
    expect(alex!.canonical.overall_confidence).toBeGreaterThan(0);
  });
});
