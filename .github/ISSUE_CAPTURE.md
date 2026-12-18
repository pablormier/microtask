# Issue capture

## Creating capture issues

This repository can capture task requests, notes, and polished reference
material through GitHub Issues. Create an issue only when the user asks to
capture something. In a chat configured with the [GitHub capture prompt](../docs/prompts/github-capture.md),
a link, screenshot, or document sent on its own is a capture request. Treat
other material shared with little or no context as a capture request when
it appears useful to keep or act on. Answer questions about a source in chat.

### Preparing issues from sources

- Read the source and infer the likely intent from its content and the user's
  message. When several interpretations are possible, propose the most
  plausible draft and state the assumption alongside it for confirmation.
  Ask a focused question if the ambiguity prevents a useful draft.
- If access is partial, state what you could verify. Ask for
  the document or a relevant excerpt if you cannot read enough to prepare a
  reliable capture.
- For reference material, write a standalone note with a specific title, the
  main takeaway, and the evidence or details needed to use it later. Preserve
  useful constraints, caveats, and source links. Use absolute URLs. For an
  attachment without a URL, cite its filename and any relevant pages or sections.
- For a concrete action the user requests or the source calls for, draft an
  issue with a verb-led title, the intended outcome, and any known acceptance
  criteria. If there is also useful reference material, give the action its
  own issue. Keep tentative ideas in the reference note.
- For an event invitation, flyer, or announcement, draft a task that reflects
  the apparent action, such as registering, replying, or deciding whether to
  attend. Include the event name, date, time and time zone when stated, venue
  or online location, and any registration link or deadline. Write the event
  date and any RSVP deadline separately in the body. Flag unclear details for
  review.
- For an article or other reading, default to a reference note. Summarize the
  main point and useful takeaways in plain language and include the original
  URL. For a screenshot, use the visible content to make the same distinction.
  An invitation suggests a task and an excerpt worth keeping suggests a note.
- For a technical or scientific article, keep the capture lightweight instead of
  writing a full paper review here; full review happens later during local
  triage using the appropriate skill. Capture only the essentials:
  - A clear, plain-language summary of what the article or paper is about.
  - Context when available (for example, where it was seen, who shared it, or
    why it matters).
  - Original source links (using absolute URLs).
  - Useful additional details only when available (such as a link to code,
    datasets, a project page, or other notable information).
  - An explicit note in the body stating that during triage this note should be
    replaced in place (using the appropriate skill) instead of creating a new
    note.

### Publishing issues

Create one issue per capture and apply the `microtask-capture` label. Put the
complete capture in the issue body. When the user supplies text to save as
written, preserve it, including headings, tables, code, examples, constraints,
links, and acceptance criteria. Do not add classification markers or invent
deadlines, priorities, projects, topics, owners, statuses, or implementation
details.

The `microtask-capture` label must exist in the GitHub repository for the form
to apply it. Earlier capture forms used `enhancement`; relabel only those
existing issues that are intentionally still waiting for capture. The importer
does not treat ordinary enhancement issues as captures.

Always show the proposed titles, bodies, and label together and ask the user
to approve the drafts. Wait for explicit approval after showing the drafts,
even when the original request was to create an issue. Create only the issues
the user approves. Leave them open for import and return their numbers and URLs.

## Importing and triaging locally

The importer saves each issue as an unassigned note marked `needs_review`. The
note title is the issue title; its body is the issue body (or empty when the
issue has no body). The original issue URL remains available in the note, and
the importer closes an issue only after the local capture is durable and any
configured sync succeeds. Closing means “captured,” not “work completed.”

Triage notes with `mt list --needs-review` (or `mt list --triage --full`) and
inspect them with `mt read`. Keep useful source text with minimal edits, except
for captures meant to be expanded during triage with a dedicated skill (such as
a technical or scientific article reviewed with `mt-paper-review`), where the
processed result replaces the captured note in place at the same reference
instead of creating a new note, preserving verified links and relevant context.
Leave reference material as a note. For a pure action, convert the note to a
task (`mt convert REF task`) after reviewing it. For mixed reference and action
content, keep the reference as a note and create a separate task for the
action. Clear `needs_review` (`mt edit REF --no-needs-review`) only after the
full disposition is complete and approved. Relative Markdown links in the
dashboard resolve from the captured card's local folder, so use absolute URLs
for links that should keep working after capture. The issue URL is kept with
the note for source context.

If an open issue changes after capture, the importer leaves it open and stops
instead of replacing a note that may already contain triage edits. Compare the
issue with the local note, reconcile the wanted text through `mt`, sync the
approved result when required by workspace settings, then close the issue once
the capture is reconciled. The source hash is command-owned; do not edit it to
bypass this conflict. There is no automatic conflict-reset command.
