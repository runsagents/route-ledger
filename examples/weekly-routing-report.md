# Weekly routing report — SYNTHETIC DATA

Period: 2026-07-06 to 2026-07-11 · 40 runs · Generated locally by route-ledger v1

> This report uses synthetic demonstration data. It is not a benchmark or a claim about any real model.

## Routing decisions

Policy: at least **5 runs per task/model** and **80% acceptance**. Cost ranking uses risk-adjusted cost per accepted run.

### Invoice Extraction

**frontier-v1** (low confidence, n=5) — $3.04 per accepted run.

| Model | Tier | n | Accepted | Observed cost | Expected-loss adjustment | Risk-adjusted / accepted | Eligibility |
|---|---:|---:|---:|---:|---:|---:|---|
| balanced-v1 | balanced | 5 | 100.0% | $20.03 | $4.00 | $4.81 | eligible |
| economy-v1 | economy | 5 | 80.0% | $52.51 | $29.00 | $20.38 | eligible |
| frontier-v1 | frontier | 5 | 100.0% | $13.20 | $2.00 | $3.04 | eligible |

### Risk Memo

**NO RECOMMENDATION** (none confidence) — No model has the minimum 5 runs required to recommend. Keep logging runs.

| Model | Tier | n | Accepted | Observed cost | Expected-loss adjustment | Risk-adjusted / accepted | Eligibility |
|---|---:|---:|---:|---:|---:|---:|---|
| balanced-v1 | balanced | 3 | 100.0% | $67.88 | $27.00 | $31.63 | insufficient_sample |
| economy-v1 | economy | 3 | 66.7% | $135.67 | $277.00 | $206.34 | insufficient_sample |
| frontier-v1 | frontier | 4 | 100.0% | $51.51 | $2.00 | $13.38 | insufficient_sample |

### Support Reply

**frontier-v1** (low confidence, n=5) — $1.71 per accepted run.

| Model | Tier | n | Accepted | Observed cost | Expected-loss adjustment | Risk-adjusted / accepted | Eligibility |
|---|---:|---:|---:|---:|---:|---:|---|
| balanced-v1 | balanced | 5 | 100.0% | $9.01 | $2.00 | $2.20 | eligible |
| economy-v1 | economy | 5 | 60.0% | $28.50 | $54.00 | $27.50 | below_quality_threshold |
| frontier-v1 | frontier | 5 | 100.0% | $6.54 | $2.00 | $1.71 | eligible |

## Cost and loss assumptions

Observed cost = token inference + human review + correction time + explicit rerun cost. Risk-adjusted cost adds a configurable severity proxy; v1 defaults are:

| Defect severity | Loss proxy |
|---|---:|
| none | $0.00 |
| minor | $2.00 |
| major | $25.00 |
| critical | $250.00 |

These are decision assumptions, not measured universal losses. Replace them with your own incident economics. Small samples are labeled honestly; confidence reflects sample size, not causal certainty.

