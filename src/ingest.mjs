import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const MODEL_TIERS = new Set(["economy", "balanced", "frontier"]);
const STATUSES = new Set(["accepted", "rolled_back"]);
const SEVERITIES = new Set(["none", "minor", "major", "critical"]);
const DATA_SOURCES = new Set(["production", "synthetic"]);

function assertString(event, field, errors) {
  if (typeof event[field] !== "string" || event[field].trim() === "") {
    errors.push(`${field} must be a non-empty string`);
  }
}

function assertNumber(event, field, errors, { integer = false } = {}) {
  const value = event[field];
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    errors.push(`${field} must be a non-negative finite number`);
  } else if (integer && !Number.isInteger(value)) {
    errors.push(`${field} must be an integer`);
  }
}

export function validateEvent(event) {
  const errors = [];
  if (!event || typeof event !== "object" || Array.isArray(event)) {
    return { valid: false, errors: ["event must be an object"] };
  }

  for (const field of ["schema_version", "run_id", "timestamp", "task_class", "model"]) {
    assertString(event, field, errors);
  }
  if (event.schema_version !== "1.0") errors.push("schema_version must be 1.0");
  if (typeof event.timestamp === "string" && Number.isNaN(Date.parse(event.timestamp))) {
    errors.push("timestamp must be a valid date-time");
  }
  if (!MODEL_TIERS.has(event.model_tier)) errors.push("model_tier must be economy, balanced, or frontier");
  if (!DATA_SOURCES.has(event.data_source)) errors.push("data_source must be production or synthetic");

  for (const field of [
    "input_tokens",
    "output_tokens",
    "input_cost_per_million_usd",
    "output_cost_per_million_usd",
    "wall_clock_ms",
    "human_review_minutes",
    "reviewer_hourly_rate_usd"
  ]) {
    assertNumber(event, field, errors, { integer: ["input_tokens", "output_tokens", "wall_clock_ms"].includes(field) });
  }

  if (!event.corrections || typeof event.corrections !== "object") {
    errors.push("corrections must be an object");
  } else {
    assertNumber(event.corrections, "count", errors, { integer: true });
    assertNumber(event.corrections, "minutes", errors);
  }
  if (!event.reruns || typeof event.reruns !== "object") {
    errors.push("reruns must be an object");
  } else {
    assertNumber(event.reruns, "count", errors, { integer: true });
    assertNumber(event.reruns, "cost_usd", errors);
  }
  if (!event.outcome || typeof event.outcome !== "object") {
    errors.push("outcome must be an object");
  } else {
    if (!STATUSES.has(event.outcome.status)) errors.push("outcome.status must be accepted or rolled_back");
    if (!SEVERITIES.has(event.outcome.defect_severity)) {
      errors.push("outcome.defect_severity must be none, minor, major, or critical");
    }
  }

  return { valid: errors.length === 0, errors };
}

export function parseJsonl(text, { source = "input" } = {}) {
  const events = [];
  const seenIds = new Set();
  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (line === "") continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch (error) {
      throw new Error(`${source}:${index + 1}: invalid JSON (${error.message})`);
    }
    const result = validateEvent(event);
    if (!result.valid) {
      throw new Error(`${source}:${index + 1}: ${result.errors.join("; ")}`);
    }
    if (seenIds.has(event.run_id)) {
      throw new Error(`${source}:${index + 1}: duplicate run_id ${event.run_id}`);
    }
    seenIds.add(event.run_id);
    events.push(event);
  }
  if (events.length === 0) throw new Error(`${source}: no run events found`);
  return events;
}

export async function readEvents(filePath) {
  return parseJsonl(await readFile(filePath, "utf8"), { source: filePath });
}

async function main() {
  const filePath = process.argv[2];
  if (!filePath) throw new Error("Usage: node src/ingest.mjs <runs.jsonl>");
  const events = await readEvents(filePath);
  const taskClasses = new Set(events.map((event) => event.task_class));
  const models = new Set(events.map((event) => event.model));
  process.stdout.write(`Validated ${events.length} run events across ${taskClasses.size} task classes and ${models.size} models.\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`route-ledger ingest error: ${error.message}\n`);
    process.exitCode = 1;
  });
}
