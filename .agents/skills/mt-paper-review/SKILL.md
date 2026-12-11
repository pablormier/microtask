---
name: mt-paper-review
description: Critically read a research paper, explain its technical core clearly, surface decisive weaknesses, and propose the review as a microtask Note.
metadata:
  version: "2.0.0"
---

# Critical paper review

Produce a critical, technically grounded review of a research paper and propose
it as a microtask Note.

Your review has three goals:

1. **Make the technical content genuinely clear.** Use plain language, concrete
   examples, and guided walkthroughs of the parts that actually carry the claims.
   Bridge every intuition directly to the real technical core (equations, loss or
   reward definitions, data flow, experimental design) so the reader understands
   the actual mechanism—never a superficial ELI5 summary.
2. **Follow the standard review structure unless it clearly does not fit.** Use
   [note-outline.md](assets/note-outline.md) by default, omitting only clearly
   inapplicable sections (such as `Code audit` when there is no code). If the
   paper genuinely does not fit this outline (e.g. pure theory, perspective,
   clinical trial, systematic review, or resource paper), propose an alternative
   structure to the user and agree on it before drafting the Note.
3. **Find clear, decisive weaknesses.** Look for where the main hypothesis could
   collapse—load-bearing assumptions, simple baselines or controls the authors
   did not test, shortcuts, leakage, confounders, or cheap falsification checks.

## Source and context

Accept an uploaded paper, local file, or source URL, plus any review focus. Read
the full paper before reviewing; an abstract alone is not enough. If access is
incomplete, state what you read, limit claims accordingly, and ask for missing
material.

Use a temporary working directory (your scratch directory, or `.mt/tmp/` in a
microtask workspace) only when downloads, extracted text, rendered pages, or
draft files are needed; skip it otherwise.

Before drafting, gather brief context when available:

- **Literature:** Run a few targeted searches (not an exhaustive survey) for
  closely related prior or concurrent work, omitted standard baselines, or
  notable critiques/replications that change how the paper's contribution or
  evaluation should be read. If search is unavailable, note that novelty is
  assessed from the paper alone.
- **Workspace:** In a microtask workspace, briefly check existing cards (e.g.
  `./mt search` or `./mt list --tag paper-review`) for related reviews or active
  projects, and link clear connections with `@ref` at the end of the Note.

## Review structure

Follow the sections in [note-outline.md](assets/note-outline.md) in order:

- **Elevator pitch & key lesson:** One jargon-free paragraph explaining why the
  paper is worth knowing (or not), what is genuinely interesting, surprising, or
  transferable beyond "another method/benchmark for X", and any cautionary
  lesson. Do not paraphrase the abstract, lead with acronyms, or use promotional
  language.
- **Paper map:** Paper type (methods, benchmarking, experimental, observational,
  clinical, theoretical, review, resource, or application), research question,
  intended contribution, main findings, and key uncertainties.
- **Data and evaluation:** Compact table of datasets (type, scale, source, role
  such as training/testing/external validation), baselines, and evaluation
  strategy or metrics.
- **How it actually works:**
  - *Intuition via a concrete example:* Walk one concrete input through the
    method or study design to its output or decision. Show what is learned,
    frozen, or hardcoded when it matters; use a short analogy or pseudocode if
    it clarifies the flow.
  - *Technical core:* Explicitly connect that example to the formal specifics
    that carry the claims—equations, objectives, data flow, and assumptions
    needed to judge validity or expose incoherences.
  - *Parked technicalities:* Briefly separate secondary engineering or
    scalability details (distributed training, batching tricks, runtime
    optimizations) so they do not obscure the core mechanism.
- **Critical assessment & falsification:** Adapt the lens to the paper type
  (methods: optimization incentives, shortcuts, leakage, math, baselines;
  experimental: controls and confounders; observational/clinical: selection
  bias, confounding, reverse causality, endpoints; theoretical: assumptions and
  boundary conditions; review: evidence selection). Cover four checks:
  - *Claims vs. evidence:* Separate what the results actually demonstrate from
    what the authors interpret or extrapolate (e.g. predictive accuracy is not
    mechanistic understanding or causality).
  - *How the main hypothesis could collapse:* Identify the single most
    load-bearing assumption (or say plainly if none carries the paper). Check
    for internal or mathematical incoherences, leakage, confounders, or
    circular evaluation. For methods papers, contrast what the authors want the
    system to learn with what it is actually optimized to do, and construct the
    simplest shortcut or degenerate solution that could achieve the reported
    numbers without solving the real problem. Mark unverified shortcuts as
    hypotheses and note which undocumented details determine their severity.
  - *Simple untested baselines or controls:* Ask what the paper adds over the
    cheapest credible comparator—an existing score, heuristic, stripped-down
    ablation, or basic control on the same split and metric. Check the paper and
    supplement and state whether an equivalent was tested.
  - *Minimal falsification test:* Name the claim at risk and the strongest
    competing explanation, then specify the cheapest check to distinguish them
    (preferring existing data, labels, or evaluation-time controls before new
    data collection or retraining). State what changes, what stays fixed, and
    which result would break the claim.
- **Code audit** *(when code is available)*: Record the inspected version or
  commit. Focus on substantive issues affecting validity or reproducibility:
  bugs, paper-vs-code discrepancies, mathematical mismatches, undocumented
  preprocessing, shared vs. frozen weights, leakage, or silent defaults. Leave
  exhaustive inventories (file trees, full parameter tables, install/CLI dumps)
  for follow-up Q&A unless asked. Do not claim to have run code based on
  inspection.
- **Context and related work:** Verified related work, omitted baselines,
  critiques, and `@ref` links to relevant microtask cards with a brief note on
  why each matters.

## Evidence standards

Base the review primarily on the paper. Clearly separate paper statements, code
evidence, external findings, your own assessment, and missing details. Mark
unclear or missing details as not reported rather than guessing. Cite sections,
pages, figures, tables, equations, code files, and external sources only when
verified; never fabricate citations or results.

## Microtask Note workflow and follow-up Q&A

Follow the [microtask skill](../microtask/SKILL.md) for all card operations.

- **Full review (default):** In a microtask workspace, present the review
  directly as a complete microtask Note proposal (title, properties, and full
  Markdown body) so the user can review and suggest changes before creation.
  Wait for agreement unless the user explicitly asked for immediate creation.
  Save with `./mt note --title "Paper review: TITLE" --tag paper-review --file -`
  (plus any agreed `--tag`, `--topic`, or `--project`). Outside a microtask
  workspace, present the review in chat and save only to a destination the user
  requests.
- **Structure mismatch:** If the paper clearly does not fit
  [note-outline.md](assets/note-outline.md), propose an alternative section
  outline first and confirm with the user before drafting the Note proposal.
- **Targeted questions & follow-up Q&A:** If the user asks a specific question
  instead of a full review—or asks follow-up questions about methods, math, or
  code—answer directly without forcing the full template. Provide formal detail
  (inputs, dimensions, preprocessing, parameters/defaults, failure modes,
  minimum steps to run) as needed. Append substantive follow-up discussion to
  the existing Note with `./mt edit REF --body --append --file -` only when
  asked; never create a new Note per question or overwrite a review
  automatically.
