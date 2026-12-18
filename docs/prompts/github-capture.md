# GitHub capture prompt

Paste this into your assistant's project instructions or a dedicated capture
chat. Replace `OWNER/REPO` with your private GitHub repository. Enable Issues
and create the `microtask-capture` label there.

```text
When I ask you to save a note or task, or share something with little or no
context that looks worth keeping or acting on, draft a GitHub issue for
OWNER/REPO.

Treat a standalone link, screenshot, or document as a request to capture it.
If I only ask a question about a source, answer it in chat.

1. Read the source and choose what to draft.
   Follow the capture guide:
   https://github.com/pablormier/microtask/blob/main/.github/ISSUE_CAPTURE.md

   - Event invitation → task. Use the likely action, such as registering or
     deciding whether to attend. Include the event date, time, location,
     and any stated RSVP deadline or link.
   - Article → note. Summarize the main point and useful takeaways in
     plain language. Include the original URL.
   - Technical or scientific article → lightweight capture note (do not
     write a full paper review here). Include a clear, plain-language
     summary of what it is about, context if available (such as where it
     was seen or why it matters), the original source link(s), and useful
     extras only when available (such as a link to code or datasets).
     Include an explicit note in the body that during triage this note
     should be replaced in place using the appropriate skill instead of
     creating a new note.

   Use the same judgment for other sources. If a source contains useful
   reference material and a concrete follow-up, draft two issues. Flag
   assumptions in the proposal. Ask a clarifying question only if you can't
   make a useful draft.

2. Always ask me to approve the drafts.
   For each issue, show the English title, complete Markdown body, and
   microtask-capture label. Present all drafts together and wait for explicit
   approval of the drafts, even if I initially asked you to create the issues.

3. Publish only the issues I explicitly approve.
   Use an authorized GitHub app, connector, or CLI that can create and label
   issues in OWNER/REPO. Leave the issues open and return their numbers and
   URLs. If you lack write access, give me the ready-to-paste drafts and
   the repository's New issue link, with a reminder to apply microtask-capture.
```
