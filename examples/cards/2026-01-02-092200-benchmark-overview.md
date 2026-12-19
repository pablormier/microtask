---
id: 2026-01-02-092200-benchmark-overview
title: Benchmark overview · How the pipeline works
kind: note
priority: none
project: Folding Benchmark
topic: research/evaluation
created: '2026-01-02T09:00:00'
updated: '2026-01-05T09:00:00'
tags:
- benchmark
- evaluation
- overview
---
End-to-end overview of how the folding benchmark turns raw targets into calibrated scores and lab readouts.

## Pipeline flowchart

```mermaid
flowchart TD
    A[Candidate protein targets] --> B[Audit train/test split]
    B --> C[Frozen evaluation manifest]
    C --> D[Run structure prediction baseline]
    E[Reference PDB structures] --> F[Score per target]
    D --> F
    C -. Manifest lock .-> F
    F --> G[Calibration & lab readout]
    style A fill:#fce5b5,stroke:#be8d32
    style C fill:#cee4f5,stroke:#3273a1
    style D fill:#cee4f5,stroke:#3273a1
    style F fill:#c4eadc,stroke:#228468
    style G fill:#c4eadc,stroke:#228468
```

## Scoring formula

Each target $t \in \{1, \dots, N\}$ is scored independently before averaging, so long chains do not dominate the headline TM-score:

$$
\overline{\mathrm{TM}}_{\text{per-target}} = \frac{1}{N} \sum_{t=1}^{N} \mathrm{TM}_t, \qquad \mathrm{TM}_t \in (0, 1].
$$

## Calibration snapshot & handout

Current validation calibration plot (see also the meeting handout [readout-handout.pdf](../attachments/a794556d021a-readout-handout.pdf)):

![Calibration by confidence bin](../attachments/7e90088c560c-calibration-by-bin.svg)

## Key stages

| Stage | Owner card | Output |
| --- | --- | --- |
| Split audit | @dc4f2dc1 | Frozen manifest with exclusions logged |
| Confidence calibration | @c07d99b2 | Per-bin accuracy vs. pLDDT |
| Lab readout | @f19f2a4e | Summary slides and handout PDF |

> Keep every rerun reproducible: pin the manifest hash and model weights before comparing scores.

```bash
./mt list --project "Folding Benchmark"
```

## Release checklist

- [x] Freeze the split manifest and document exceptions in @9bae409b
- [x] Verify per-target aggregation against the pooled baseline
- [ ] Review low-count confidence bins before the lab meeting
