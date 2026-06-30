#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadOutputConfig, runPipeline } from "./pipeline.js";

function printUsage(): void {
  console.log(`Usage: transform [options]

Options:
  --csv <path>       Recruiter CSV export
  --ats <path>       ATS JSON blob
  --notes <dir>      Directory of recruiter .txt notes
  --config <path>    Output projection config JSON
  --out <path>       Write JSON output to file (default: stdout)
  --candidate <id>   Filter to a specific candidate_id
  --help             Show this help
`);
}

function parseArgs(argv: string[]): Record<string, string | boolean> {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printUsage();
    process.exit(0);
  }

  const csvPath = args.csv as string | undefined;
  const atsPath = args.ats as string | undefined;
  const notesDir = args.notes as string | undefined;

  if (!csvPath && !atsPath && !notesDir) {
    console.error("Error: provide at least one input via --csv, --ats, or --notes");
    printUsage();
    process.exit(1);
  }

  const config = loadOutputConfig(args.config as string | undefined);
  const results = runPipeline(
    {
      csvPath,
      atsPath,
      notesDir,
      candidateId: args.candidate as string | undefined,
    },
    config,
  );

  const payload = results.length === 1 ? results[0].projected : results.map((r) => r.projected);
  const json = JSON.stringify(payload, null, 2);

  const outPath = args.out as string | undefined;
  if (outPath) {
    mkdirSync(dirname(resolve(outPath)), { recursive: true });
    writeFileSync(outPath, json, "utf-8");
    console.error(`Wrote ${results.length} profile(s) to ${outPath}`);
  } else {
    console.log(json);
  }
}

const entry = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === entry) {
  main();
}
