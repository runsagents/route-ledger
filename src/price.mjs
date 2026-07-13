export const DEFAULT_SEVERITY_LOSS_USD = Object.freeze({
  none: 0,
  minor: 2,
  major: 25,
  critical: 250
});

function round(value, digits = 6) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function priceRun(event, { severityLossUsd = DEFAULT_SEVERITY_LOSS_USD } = {}) {
  const inferenceCost =
    (event.input_tokens / 1_000_000) * event.input_cost_per_million_usd +
    (event.output_tokens / 1_000_000) * event.output_cost_per_million_usd;
  const reviewCost = (event.human_review_minutes / 60) * event.reviewer_hourly_rate_usd;
  const correctionCost = (event.corrections.minutes / 60) * event.reviewer_hourly_rate_usd;
  const rerunCost = event.reruns.cost_usd;
  const observedCost = inferenceCost + reviewCost + correctionCost + rerunCost;
  const severity = event.outcome.defect_severity;

  if (!(severity in severityLossUsd)) {
    throw new Error(`No expected-loss assumption configured for defect severity: ${severity}`);
  }

  const expectedLoss = severityLossUsd[severity];

  return {
    inference_cost_usd: round(inferenceCost),
    review_cost_usd: round(reviewCost),
    correction_cost_usd: round(correctionCost),
    rerun_cost_usd: round(rerunCost),
    observed_cost_usd: round(observedCost),
    expected_loss_adjustment_usd: round(expectedLoss),
    risk_adjusted_cost_usd: round(observedCost + expectedLoss)
  };
}

export function summarizeRuns(events, options = {}) {
  if (events.length === 0) {
    throw new Error("Cannot summarize an empty set of runs");
  }

  const priced = events.map((event) => priceRun(event, options));
  const sum = (field) => priced.reduce((total, item) => total + item[field], 0);
  const acceptedRuns = events.filter((event) => event.outcome.status === "accepted").length;
  const totalObservedCost = sum("observed_cost_usd");
  const totalExpectedLoss = sum("expected_loss_adjustment_usd");
  const totalRiskAdjustedCost = sum("risk_adjusted_cost_usd");

  return {
    sample_size: events.length,
    accepted_runs: acceptedRuns,
    rolled_back_runs: events.length - acceptedRuns,
    acceptance_rate: round(acceptedRuns / events.length),
    total_inference_cost_usd: round(sum("inference_cost_usd")),
    total_review_cost_usd: round(sum("review_cost_usd")),
    total_correction_cost_usd: round(sum("correction_cost_usd")),
    total_rerun_cost_usd: round(sum("rerun_cost_usd")),
    total_observed_cost_usd: round(totalObservedCost),
    total_expected_loss_adjustment_usd: round(totalExpectedLoss),
    total_risk_adjusted_cost_usd: round(totalRiskAdjustedCost),
    observed_cost_per_run_usd: round(totalObservedCost / events.length),
    risk_adjusted_cost_per_run_usd: round(totalRiskAdjustedCost / events.length),
    risk_adjusted_cost_per_accepted_run_usd:
      acceptedRuns === 0 ? null : round(totalRiskAdjustedCost / acceptedRuns),
    average_wall_clock_ms: round(
      events.reduce((total, event) => total + event.wall_clock_ms, 0) / events.length
    ),
    total_corrections: events.reduce((total, event) => total + event.corrections.count, 0),
    total_reruns: events.reduce((total, event) => total + event.reruns.count, 0)
  };
}
