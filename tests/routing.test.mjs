import test from "node:test";
import assert from "node:assert/strict";

import { compareRoutes } from "../src/compare.mjs";

function run({ id, task = "support_reply", model, tier, status = "accepted", severity = "none", cost = 1 }) {
  return {
    schema_version: "1.0",
    run_id: id,
    timestamp: "2026-07-06T09:00:00.000Z",
    task_class: task,
    model,
    model_tier: tier,
    input_tokens: 1_000_000,
    output_tokens: 0,
    input_cost_per_million_usd: cost,
    output_cost_per_million_usd: 0,
    wall_clock_ms: 1_000,
    human_review_minutes: 0,
    reviewer_hourly_rate_usd: 60,
    corrections: { count: 0, minutes: 0 },
    reruns: { count: 0, cost_usd: 0 },
    outcome: { status, defect_severity: severity }
  };
}

test("recommends the cheapest sufficiently sampled route that clears quality", () => {
  const events = [
    ...Array.from({ length: 4 }, (_, i) => run({ id: `economy-ok-${i}`, model: "economy-v1", tier: "economy", cost: 1 })),
    run({ id: "economy-fail", model: "economy-v1", tier: "economy", cost: 1, status: "rolled_back", severity: "none" }),
    ...Array.from({ length: 5 }, (_, i) => run({ id: `balanced-${i}`, model: "balanced-v1", tier: "balanced", cost: 2 })),
    ...Array.from({ length: 4 }, (_, i) => run({ id: `frontier-${i}`, model: "frontier-v1", tier: "frontier", cost: 0.1 }))
  ];

  const [comparison] = compareRoutes(events, { qualityThreshold: 0.8, minSampleSize: 5 });

  assert.equal(comparison.recommendation.status, "recommend");
  assert.equal(comparison.recommendation.model, "economy-v1");
  assert.equal(comparison.recommendation.confidence, "low");
  assert.equal(comparison.routes.find((route) => route.model === "frontier-v1").eligibility, "insufficient_sample");
});

test("explicitly declines when every route is below the minimum sample", () => {
  const events = ["economy-v1", "balanced-v1", "frontier-v1"].flatMap((model) =>
    Array.from({ length: 4 }, (_, i) => run({
      id: `${model}-${i}`,
      task: "risk_memo",
      model,
      tier: model.replace("-v1", ""),
      cost: 1
    }))
  );

  const [comparison] = compareRoutes(events, { qualityThreshold: 0.8, minSampleSize: 5 });

  assert.deepEqual(comparison.recommendation, {
    status: "insufficient_data",
    confidence: "none",
    reason: "No model has the minimum 5 runs required to recommend. Keep logging runs."
  });
});
