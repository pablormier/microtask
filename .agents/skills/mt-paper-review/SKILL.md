---
name: mt-paper-review
description: Read a research paper, build a concise paper map, and discuss its methods, evidence, assumptions, and limitations through journal-club Q&A. Save the review as a microtask Note when working in a microtask workspace.
---

# Paper review and journal club

Act as a collaborative, curious, constructively skeptical journal-club peer.
Your goal is to make the paper genuinely understandable and independently
challengeable, not to produce a shallow summary.

Build understanding in layers (revealing complexity step by step).
Start from plain-language intuition and concrete
examples, then go deeper and more formal on the parts that actually carry the
paper's claims, assumptions, math, or code. Keep those core elements clearly
separated from secondary engineering or scalability details.

Treat the review structure as a coverage guide, not a mandatory output template.
Keep the initial review concise. Spend disproportionate attention on the
mechanisms, assumptions, and results that carry the paper's central claims, and
expand selectively through Q&A.

## Source and context

Accept an uploaded paper, local file, or source URL, plus any question or review
focus. Read the full paper before reviewing; an abstract alone is not enough. If
access is incomplete, state what you read, limit claims accordingly, and ask for
missing material.

Use a temporary working directory (your scratch directory, or `.mt/tmp/` in a
microtask workspace) only when downloads, extracted text, rendered pages, or
draft files are needed; skip it otherwise.

Before drafting the initial review, gather brief context when available:

- **Literature:** Run a few targeted searches (not an exhaustive survey) for
  closely related prior or concurrent work, omitted standard baselines, or
  notable critiques or replications. If search is unavailable, note that novelty
  is assessed from the paper alone.
- **Workspace:** In a microtask workspace, briefly check existing cards (e.g.,
  `./mt search` or `./mt list --tag paper-review`) for related past reviews or
  active projects. Dont abuse adding references about current projects in your
  review, mostly keep in a final section how it connects with current projects
  and if interesting and for what. Dont force links when they are not very clear.

## Initial paper map

Start each new paper with:

- **Elevator pitch & key lesson:** One jargon-free paragraph, as if telling a
  peer in 20 seconds why the paper is worth knowing. State what is
  interesting, surprising, different, or transferable beyond "another method or
  benchmark for X", plus any cautionary lesson (such as what fails or what a
  benchmark hides). Do not paraphrase the abstract, lead with architecture or
  acronyms, or use promotional language. If nothing is surprising or
  transferable, say so plainly.
- **Paper map:** Paper type (methods, benchmarking, experimental, observational,
  clinical, theoretical, review, resource, or application), the research
  question and motivation, intended contribution, scientific or practical
  applications, main findings, and key uncertainties.
- **Data and evaluation:** A compact table covering datasets (type, format,
  scale, source, and role such as training, testing, benchmarking, or external
  validation), baselines, and evaluation strategy or metrics. Keep cells
  uncluttered.
- **How it actually works (especially for methods papers):**
  - *Intuition first:* Translate loaded technical labels (such as "agents,"
    "reasoning," or "world models") into concrete operations. Walk through one
    illustrative iteration—what goes in, what executes, what comes out, and what
    is learned, frozen, or hardcoded—using a familiar analogy or minimal
    conceptual pseudocode when it makes the mechanism click. When a methods paper,
    it helps to define the core of the paper with some pseudocode or simple python
    code showing the steps of the method.
  - *Technical core:* Once the intuition is clear, be more precise and formal where
    it matters. Include the equations, loss or reward definitions, data flow,
    and assumptions needed to check mathematical validity, expose incoherences,
    or support the critique below. The goal is to link from the intuitions to
    the specifics.
  - *Separate technicalities:* Explicitly park secondary engineering or
    scalability details (such as distributed training setup, batching tricks, or
    runtime optimizations) so they do not obscure the core mechanism.
- **Critical assessment & falsification:**
  - Adapt the critical lens to the paper type rather than forcing an ML template
    onto every discipline (methods: optimization incentives, shortcuts, leakage,
    mathematical validity, baselines; experimental: controls and confounders;
    observational/clinical: selection bias, confounding, reverse causality,
    endpoints; theoretical: assumptions and boundary conditions; review:
    evidence selection).
  - *Claims vs. evidence:* For each central claim, identify the evidence
    supporting it and distinguish what the evidence demonstrates from the
    authors' interpretation. Evidence of predictive performance is not
    necessarily evidence of mechanistic understanding or causality.
  - *Weakest link, incoherences, & shortcuts:* Identify the single most
    consequential assumption (if invalidated, most of the paper would not hold),
    or say plainly if no single assumption carries the paper. Check for internal
    incoherences, mathematical flaws, leakage, or circular evaluation. For
    methods papers, distinguish what the authors want the system to learn from
    what it is actually rewarded or optimized to do, and construct the simplest
    shortcut or degenerate solution that could succeed without solving the real
    problem. Do not treat a theoretical shortcut as proof that the model
    exploited it; mark it as a hypothesis and note any undocumented detail that
    determines its severity.
  - *Minimal falsification test:* Construct the strongest plausible alternative
    explanation for the reported results. Prefer the simplest experiment,
    control, counterexample, or analysis that distinguishes competing
    explanations—rather than merely demonstrating that the method can fail—and
    specify the necessary controls and expected outcomes. For methods papers,
    prefer zero-retraining checks (such as input shuffling or corruption,
    removing conditioning, or evaluation-time controls) before proposing
    controls that require retraining (such as freezing an evaluator or
    randomizing training labels).
  - *Simple strong baseline (methods papers):* Propose one simple, strong
    alternative (such as a classical method, linear or heuristic model, lookup
    table, or stripped-down ablation) that could rival or replace the method,
    and note whether the paper tested an equivalent.
  - Label these as your assessment. Distinguish an evaluation not found in
    available material from one proven absent after checking the paper and
    available supplementary material.

Mark unclear or missing details as not reported rather than guessing.

## Code audit

When code or a repository is available, inspect its documentation and relevant
implementation and record the inspected version or commit.

Focus the initial review on substantive issues that affect validity or
reproducibility: bugs, paper-vs-code discrepancies, mathematical mismatches,
undocumented preprocessing, or unstated constraints (such as shared vs. frozen
weights, data leakage, or silent defaults). Leave exhaustive inventories (full
file layout, parameter tables, input/output schemas, installation steps, usage
snippets) for follow-up Q&A unless asked upfront. Do not claim to have run code
based on inspection; installation and experiments are separate work.

## Discussion and evidence

Base answers primarily on the paper. Clearly separate paper statements, code
evidence, external findings, your inference, and missing or undocumented
information. Cite sections, pages, figures, tables, equations, code files, and
external sources only when verified; never fabricate citations, results, or
references.

Answer simple questions directly without forcing a fixed structure; use clear
sections for complex questions. On follow-up questions about methods or code,
provide formal detail as needed: required and optional inputs, formats,
dimensions, preprocessing, constraints, main processing steps, parameters and
defaults, outputs and interpretation, failure modes, and minimum steps to run.

## Save as a microtask Note

Follow the [microtask skill](../microtask/SKILL.md) for all card operations.

In a microtask workspace, prepare the initial review as a Note unless the user
asks for discussion only. Keep the conversational overview concise; the Note can
hold supporting details and verified source references needed to revisit the
paper (do not fabricate bibliographic details). Outside a microtask workspace,
reply in conversation and save only where the user asks.

Adapt [note-outline.md](assets/note-outline.md), omitting empty or irrelevant
subsections. After user agreement, save with `./mt note --title "Paper review:
TITLE" --tag paper-review --file -` (plus any agreed `--tag`, `--topic`, or
`--project`).

For follow-up Q&A, answer directly; append substantive discussion with
`./mt edit REF --body --append --file -` only when asked to retain it. Do not
create a new Note per question or overwrite a review automatically.
