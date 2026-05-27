# tom-dev-flow

> TomDevFlow — read a Jira QA comment, verify each finding in your running app via Playwright/Chrome DevTools MCP, and produce red-annotated screenshots to paste back into Jira. **Verification only — it does not write fix code.**

The loop a dev runs after QA files findings: open the Jira issue, read the
numbered list ("1/ tooltip hidden 2/ error area must hide 3/ translate 5
languages 4/ no red border"), fix it, then prove each fix in the real app and
send QA annotated screenshots. This plugin automates everything except the
fixing.

## Why

Doing it by hand is fiddly and error-prone:
- QA comments mix numbered prose + screenshots + "applies to both hotel & room".
- Verifying in a live Angular app means logging in, opening the right modal, and
  driving components into edge states — easy to do flakily.
- Injecting into `<input type=file>` to test uploads jams Playwright MCP with
  stuck file-chooser modals.
- Old Angular won't even `ng serve` on a modern Node (`No such module:
  http_parser`).
- The QA-friendly part — a red box around exactly what changed — gets skipped.

TomDevFlow encodes the working recipe (and its hard-won lessons) as skills.

## Install

```bash
/plugin marketplace add dongquoctien/claude-code-plugins
/plugin install tom-dev-flow@dongquoctien-claude-plugins
```

Needs the `mcp-atlassian` MCP (to read Jira) and a browser MCP — Playwright
(recommended) or Chrome DevTools.

## Pipeline

```
/tom-dev-flow:tom-init                 # once per project → .claude/tom-dev-flow.json
/tom-dev-flow:tom-read   ABC-1234      # Jira issue + QA comment + images → findings.json
        … you code the fix …
/tom-dev-flow:tom-verify ABC-1234      # start server, you log in, verify each finding (browser stays open)
/tom-dev-flow:tom-snapshot ABC-1234    # red-annotated screenshots + a Jira paste-back summary
/tom-dev-flow:tom-serve                # helper: faster ng serve + correct Node + start:fast
```

## What each skill does

- **tom-init** — detects framework, the Node version it needs, and a fast build
  config; writes `.claude/tom-dev-flow.json` (dev URL, Jira key, screenshot
  folder, optional multi-repo map).
- **tom-read** — fetches the issue + chosen QA comment + attached images via
  `mcp-atlassian`, then hands a file bundle to the **qa-issue-parser** agent,
  which emits a structured `findings.json` (one finding per QA item, with
  severity, `appliesTo`, screenshots, and a verify hint).
- **tom-verify** — confirms/starts the dev server, **pauses for you to log in
  manually** (never types or stores credentials), then verifies each finding by
  reading the DOM / computed styles or by driving the Angular component handler
  directly (`window.ng.getComponent` + `applyChanges`) for state-driven checks.
  Writes pass/fail + evidence back. Leaves the browser open.
- **tom-snapshot** — reuses the logged-in session, draws a red box + label
  around each finding's region, screenshots the viewport into
  `~/Downloads/<KEY>-qa-verified/`, drafts a per-finding summary, and offers to
  **post that comment back to Jira** (`jira_add_comment`). Images are attached
  by hand (drag-drop into the posted comment) — the MCP has no
  attachment-upload tool, and manual drag is faster than a raw REST call.
- **tom-serve** — finds a faster `ng serve` config (aot/optimization off),
  checks the Node version, and offers to add a `start:fast` npm script.

## Design notes

- **Prompt-driven, not script-heavy.** Only one helper script
  (`serve-doctor.mjs`, deterministic file parsing) + one subagent
  (`qa-issue-parser`, for token-isolated Jira parsing). Everything else is the
  skill prompt driving MCP + injecting JS.
- **Never automate login.** Stop-and-wait; the session is yours.
- **Never inject `<input type=file>`** — see
  `knowledge/angular-runtime-introspection.md`.
- **workingLanguage** (default `vi`) governs user-facing strings; identifiers
  and paths stay English.

See `docs/workflow.md` for the full diagram and `docs/findings-contract.md` for
the `findings.json` shape.

## Status

v0.1.0 — first release, modeled on a real multi-repo QA round. Verification +
annotation are solid; resume/timeline and a status skill are intentionally
deferred. Examples in the docs (Jira keys like `ABC-1234`, areas like
`hotel`/`room`) are illustrative — the plugin reads everything from your
`.claude/tom-dev-flow.json` + the Jira issue you pass.
