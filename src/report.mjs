import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

import { compareRoutes, DEFAULT_POLICY } from "./compare.mjs";
import { readEvents } from "./ingest.mjs";
import { DEFAULT_SEVERITY_LOSS_USD } from "./price.mjs";

function usd(value) {
  if (value === null) return "—";
  return `$${value.toFixed(2)}`;
}

function pct(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function titleCase(value) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function recommendationText(recommendation) {
  if (recommendation.status === "recommend") {
    return `**${recommendation.model}** (${recommendation.confidence} confidence, n=${recommendation.sample_size}) — ${usd(recommendation.risk_adjusted_cost_per_accepted_run_usd)} per accepted run.`;
  }
  return `**NO RECOMMENDATION** (${recommendation.confidence} confidence) — ${recommendation.reason}`;
}

export function renderReport(events, options = {}) {
  const policy = { ...DEFAULT_POLICY, ...options };
  const comparisons = compareRoutes(events, policy);
  const timestamps = events.map((event) => Date.parse(event.timestamp));
  const periodStart = new Date(Math.min(...timestamps)).toISOString().slice(0, 10);
  const periodEnd = new Date(Math.max(...timestamps)).toISOString().slice(0, 10);
  const synthetic = events.every((event) => event.data_source === "synthetic");
  const label = synthetic ? " — SYNTHETIC DATA" : "";
  const lines = [
    `# Weekly routing report${label}`,
    "",
    `Period: ${periodStart} to ${periodEnd} · ${events.length} runs · Generated locally by route-ledger v1`,
    "",
    synthetic
      ? "> This report uses synthetic demonstration data. It is not a benchmark or a claim about any real model."
      : "> This report contains local operational data. Review access and redaction requirements before sharing.",
    "",
    "## Routing decisions",
    "",
    `Policy: at least **${policy.minSampleSize} runs per task/model** and **${(policy.qualityThreshold * 100).toFixed(0)}% acceptance**. Cost ranking uses risk-adjusted cost per accepted run.`,
    ""
  ];

  for (const comparison of comparisons) {
    lines.push(`### ${titleCase(comparison.task_class)}`, "", recommendationText(comparison.recommendation), "");
    lines.push("| Model | Tier | n | Accepted | Observed cost | Expected-loss adjustment | Risk-adjusted / accepted | Eligibility |");
    lines.push("|---|---:|---:|---:|---:|---:|---:|---|");
    for (const route of comparison.routes) {
      lines.push(
        `| ${route.model} | ${route.model_tier} | ${route.sample_size} | ${pct(route.acceptance_rate)} | ${usd(route.total_observed_cost_usd)} | ${usd(route.total_expected_loss_adjustment_usd)} | ${usd(route.risk_adjusted_cost_per_accepted_run_usd)} | ${route.eligibility} |`
      );
    }
    lines.push("");
  }

  lines.push(
    "## Cost and loss assumptions",
    "",
    "Observed cost = token inference + human review + correction time + explicit rerun cost. Risk-adjusted cost adds a configurable severity proxy; v1 defaults are:",
    "",
    "| Defect severity | Loss proxy |",
    "|---|---:|",
    ...Object.entries(DEFAULT_SEVERITY_LOSS_USD).map(([severity, loss]) => `| ${severity} | ${usd(loss)} |`),
    "",
    "These are decision assumptions, not measured universal losses. Replace them with your own incident economics. Small samples are labeled honestly; confidence reflects sample size, not causal certainty.",
    ""
  );

  return `${lines.join("\n")}\n`;
}

function parseArgs(args) {
  const options = { input: null, output: null, ...DEFAULT_POLICY };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--out") options.output = args[++index];
    else if (arg === "--quality-threshold") options.qualityThreshold = Number(args[++index]);
    else if (arg === "--min-sample") options.minSampleSize = Number(args[++index]);
    else if (!options.input) options.input = arg;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!options.input) {
    throw new Error("Usage: node src/report.mjs <runs.jsonl> [--out report.md] [--quality-threshold 0.8] [--min-sample 5]");
  }
  if (options.output === undefined) throw new Error("--out requires a path");
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const events = await readEvents(options.input);
  const report = renderReport(events, options);
  if (options.output) {
    await mkdir(dirname(options.output), { recursive: true });
    await writeFile(options.output, report, "utf8");
    process.stdout.write(`Wrote ${options.output} from ${events.length} validated events.\n`);
  } else {
    process.stdout.write(report);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`route-ledger report error: ${error.message}\n`);
    process.exitCode = 1;
  });
}
