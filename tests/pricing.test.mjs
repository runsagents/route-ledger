import test from "node:test";
import assert from "node:assert/strict";

import { priceRun, summarizeRuns } from "../src/price.mjs";

const workedRun = {
  schema_version: "1.0",
  run_id: "pricing-worked-example",
  timestamp: "2026-07-06T09:00:00.000Z",
  task_class: "invoice_extraction",
  model: "balanced-v1",
  model_tier: "balanced",
  input_tokens: 1_000_000,
  output_tokens: 500_000,
  input_cost_per_million_usd: 2,
  output_cost_per_million_usd: 6,
  wall_clock_ms: 8_000,
  human_review_minutes: 12,
  reviewer_hourly_rate_usd: 60,
  corrections: { count: 1, minutes: 6 },
  reruns: { count: 1, cost_usd: 2.5 },
  outcome: { status: "accepted", defect_severity: "major" }
};

test("prices inference, review, correction, rerun, and expected loss independently", () => {
  assert.deepEqual(priceRun(workedRun), {
    inference_cost_usd: 5,
    review_cost_usd: 12,
    correction_cost_usd: 6,
    rerun_cost_usd: 2.5,
    observed_cost_usd: 25.5,
    expected_loss_adjustment_usd: 25,
    risk_adjusted_cost_usd: 50.5
  });
});

test("summarizes a route as cost per attempt and risk-adjusted cost per accepted run", () => {
  const accepted = { ...workedRun, outcome: { status: "accepted", defect_severity: "none" } };
  const rolledBack = {
    ...workedRun,
    run_id: "pricing-rollback",
    outcome: { status: "rolled_back", defect_severity: "critical" }
  };

  const summary = summarizeRuns([accepted, rolledBack]);

  assert.equal(summary.sample_size, 2);
  assert.equal(summary.accepted_runs, 1);
  assert.equal(summary.acceptance_rate, 0.5);
  assert.equal(summary.total_observed_cost_usd, 51);
  assert.equal(summary.total_expected_loss_adjustment_usd, 250);
  assert.equal(summary.risk_adjusted_cost_per_run_usd, 150.5);
  assert.equal(summary.risk_adjusted_cost_per_accepted_run_usd, 301);
});
