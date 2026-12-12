---
name: mt-paper-review
description: Critically read a research paper, explain how it works in plain language tied to the technical details, surface clear weaknesses, and propose the review as a microtask Note.
metadata:
  version: "2.1.1"
---

# Critical paper review

Produce a clear, critical review of a research paper and propose it as a
microtask Note.

Your review has three goals:

1. **Make the technical content genuinely clear.** Use plain language, concrete
   examples, and step-by-step walkthroughs of the parts that matter. Connect
   every example directly to the paper's actual technical details (equations,
   loss or objective, data flow, study design) so the reader understands how it
   really works—not a dumbed-down summary.
2. **Follow the standard review structure unless it clearly does not fit.** Use
   [note-outline.md](assets/note-outline.md) by default, skipping only sections
   that clearly do not apply (like `Code audit` when there is no code). If the
   paper does not fit this outline (e.g. pure theory, commentary, clinical
   trial, systematic review, or dataset paper), propose a different structure to
   the user and agree on it before drafting the Note.
3. **Find clear weaknesses.** Look for how the main claim could fall apart—the
   assumption everything depends on, simple baselines or controls the authors
   did not test, shortcuts, data leakage, confounders, or a minimal
   falsification test.

## Writing style

Write the entire review—not just the elevator pitch—in clear, everyday English
with short, direct sentences. Normal scientific terms (like *falsification*,
*confounder*, or *baseline*) are fine, but avoid dense prose and stiff
meta-jargon (like "load-bearing" or "parked technicalities"). When naming a
specific equation, loss, or measurement from the paper, explain it in plain
words first.

## Source and context

Accept an uploaded paper, local file, or source URL, plus any review focus. Read
the full paper before reviewing; an abstract is not enough. If you cannot access
part of the paper, say what you read, limit your claims, and ask for what is
missing.

Use a temporary working directory (your scratch directory, or `.mt/tmp/` in a
microtask workspace) only when you need downloads, extracted text, rendered
pages, or draft files.

Before drafting, gather brief context when available:

- **Literature:** Run a few targeted searches (not a full survey) for closely
  related work, missing standard baselines, or notable critiques and
  replications that change how the paper should be read. If search is
  unavailable, note that novelty is judged from the paper alone.
- **Workspace:** In a microtask workspace, briefly check existing cards (e.g.
  `./mt search` or `./mt list --tag paper-review`) for related reviews or active
  projects, and link clear connections with `@ref` at the end of the Note.

## Review structure

Follow the sections in [note-outline.md](assets/note-outline.md) in order:

- **Elevator pitch & key lesson:** One plain-language paragraph explaining why
  the paper is worth knowing (or not), what is genuinely surprising or useful
  beyond this one task, and any cautionary lesson. Do not rewrite the abstract,
  lead with acronyms, or use hype.
- **Paper map:** Paper type (methods, benchmark, experimental, observational,
  clinical, theoretical, review, resource, or application), research question,
  main contribution, main findings, and key open questions.
- **Data and evaluation:** A compact table of datasets (type, size, source, and
  role such as training, testing, or external validation), baselines, and
  evaluation metrics.
- **How it actually works:**
  - *Walk through one concrete example:* Take one real input, follow what the
    method or study does to it, and show the output or decision. Point out what
    is learned, frozen, or hardcoded when it matters. Use a short analogy or
    pseudocode if it helps.
  - *Connect to the technical details:* Tie that example directly to the exact
    equations, loss or objective, data flow, and assumptions needed to check the
    math or spot contradictions.
  - *Secondary engineering details:* Keep training tricks, batching, or speed
    optimizations brief and separate so they do not hide the core idea.
- **Critical assessment & falsification:** Match your checks to the paper type
  (methods: what the model is actually rewarded for, shortcuts, leakage, math,
  baselines; experimental: controls and confounders; observational/clinical:
  selection bias, confounding, reverse causality, endpoints; theoretical:
  assumptions and edge cases; review: study selection). Cover four questions:
  - *What the evidence actually proves:* Separate what the numbers show from
    what the authors claim beyond the data (for example, good prediction does
    not prove cause and effect).
  - *How the main claim could fall apart:* Name the single assumption everything
    depends on (or say plainly if there is not one). Check for contradictions,
    math errors, data leakage, confounders, or circular tests. For methods
    papers, compare what the authors want the model to learn with what the loss
    actually rewards, and describe the simplest shortcut that could get the same
    score without solving the real problem. Label unverified shortcuts as
    hypotheses and note what missing details would settle them.
  - *Simple baselines or controls the authors did not test:* Ask what the paper
    adds over the simplest fair alternative—an existing score, a simple rule, a
    simpler version of the method, or a basic control on the same split and
    metric. Check the paper and supplement and say whether they tested something
    like it.
  - *Minimal falsification test:* Name the claim at risk and the strongest
    rival explanation. Give the simplest check to tell them apart, using
    existing data or outputs before proposing new data or retraining. State what
    changes, what stays fixed, and what result would weaken the claim.
- **Code audit** *(when code is available)*: Note the version or commit you
  checked. Focus on real bugs or mismatches that affect the results: paper vs.
  code differences, math mismatches, hidden preprocessing, shared vs. frozen
  weights, leakage, or silent defaults. Save full file lists, parameter tables,
  and install steps for follow-up Q&A unless asked. Do not claim to have run
  code just from reading it.
- **Context and related work:** Verified related work, missing baselines,
  critiques, and `@ref` links to related microtask cards with a short note on
  why each matters.

## Evidence standards

Base the review mainly on the paper. Keep paper claims, code evidence, outside
sources, your own judgment, and missing details clearly separated. Mark unclear
or missing details as not reported instead of guessing. Cite sections, pages,
figures, tables, equations, code files, and outside sources only when verified;
never invent citations or results.

## Microtask Note workflow and follow-up Q&A

Follow the [microtask skill](../microtask/SKILL.md) for all card operations.

- **Full review (default):** In a microtask workspace, present the review
  directly as a complete microtask Note proposal (title, properties, and full
  Markdown body) so the user can review and suggest edits before creating it.
  Wait for agreement unless the user explicitly asked for immediate creation.
  Save with `./mt note --title "Paper review: TITLE" --tag paper-review --generated-by "mt-paper-review@VERSION" --file -`
  (plus any agreed `--tag`, `--topic`, or `--project`). Use this skill's
  `metadata.version` for `VERSION`. Outside a microtask workspace, present
  the review in chat and save only where the user asks.
- **Structure mismatch:** If the paper clearly does not fit
  [note-outline.md](assets/note-outline.md), propose a different section outline
  first and confirm with the user before drafting the Note proposal.
- **Targeted questions & follow-up Q&A:** If the user asks a specific question
  instead of a full review—or asks follow-up questions about methods, math, or
  code—answer directly without forcing the full outline. Give detailed technical
  answers (inputs, shapes, preprocessing, defaults, failure modes, steps to run)
  when needed. Append useful follow-up Q&A to the existing Note with
  `./mt edit REF --body --append --file -` only when asked; never create a new
  Note per question or overwrite a review automatically.
