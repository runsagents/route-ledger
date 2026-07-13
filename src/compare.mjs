import { summarizeRuns } from "./price.mjs";

export const DEFAULT_POLICY = Object.freeze({
  qualityThreshold: 0.8,
  minSampleSize: 5
});

function confidenceFor(sampleSize) {
  if (sampleSize >= 30) return "high";
  if (sampleSize >= 10) return "medium";
  return "low";
}

function routeEligibility(summary, policy) {
  if (summary.sample_size < policy.minSampleSize) return "insufficient_sample";
  if (summary.acceptance_rate < policy.qualityThreshold) return "below_quality_threshold";
  return "eligible";
}

function groupBy(values, key) {
  const groups = new Map();
  for (const value of values) {
    const groupKey = value[key];
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(value);
  }
  return groups;
}

export function compareRoutes(events, options = {}) {
  const policy = { ...DEFAULT_POLICY, ...options };
  if (!(policy.qualityThreshold > 0 && policy.qualityThreshold <= 1)) {
    throw new Error("qualityThreshold must be greater than 0 and at most 1");
  }
  if (!Number.isInteger(policy.minSampleSize) || policy.minSampleSize < 1) {
    throw new Error("minSampleSize must be a positive integer");
  }

  return [...groupBy(events, "task_class")]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([taskClass, taskEvents]) => {
      const routes = [...groupBy(taskEvents, "model")]
        .map(([model, modelEvents]) => {
          const summary = summarizeRuns(modelEvents, options);
          return {
            task_class: taskClass,
            model,
            model_tier: modelEvents[0].model_tier,
            ...summary,
            eligibility: routeEligibility(summary, policy)
          };
        })
        .sort((left, right) => left.model.localeCompare(right.model));

      const eligible = routes
        .filter((route) => route.eligibility === "eligible")
        .sort((left, right) =>
          left.risk_adjusted_cost_per_accepted_run_usd -
          right.risk_adjusted_cost_per_accepted_run_usd
        );

      let recommendation;
      if (eligible.length > 0) {
        const winner = eligible[0];
        recommendation = {
          status: "recommend",
          model: winner.model,
          model_tier: winner.model_tier,
          confidence: confidenceFor(winner.sample_size),
          sample_size: winner.sample_size,
          acceptance_rate: winner.acceptance_rate,
          risk_adjusted_cost_per_accepted_run_usd:
            winner.risk_adjusted_cost_per_accepted_run_usd,
          reason: `Cheapest risk-adjusted cost per accepted run among models with at least ${policy.minSampleSize} runs and ${(policy.qualityThreshold * 100).toFixed(0)}% acceptance.`
        };
      } else if (routes.every((route) => route.sample_size < policy.minSampleSize)) {
        recommendation = {
          status: "insufficient_data",
          confidence: "none",
          reason: `No model has the minimum ${policy.minSampleSize} runs required to recommend. Keep logging runs.`
        };
      } else {
        recommendation = {
          status: "no_qualifying_model",
          confidence: "none",
          reason: `No sufficiently sampled model clears the ${(policy.qualityThreshold * 100).toFixed(0)}% acceptance threshold.`
        };
      }

      return { task_class: taskClass, policy, routes, recommendation };
    });
}
