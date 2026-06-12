---
name: tom-snapshot
description: "Phase 4 of TomDevFlow. Reuse the logged-in browser session from tom-verify to capture an annotated screenshot per finding: inject a red box + label around the relevant region, screenshot the full viewport, save to <screenshots.rootDir>/<JIRA-KEY>-qa-verified/, build a per-finding summary, and offer to post it back to Jira via jira_add_comment (images attached by hand). Invoke for 'screenshot QA findings', 'chụp ảnh khoanh đỏ', '/tom-dev-flow:tom-snapshot ABC-1234'."
argument-hint: "<JIRA-KEY>"
user-invocable: true
allowed-tools: Read, Write, Edit, Glob, Grep, Bash, AskUserQuestion
---

# TomDevFlow — Snapshot for QA

Produce red-annotated screenshots (one per finding) for QA, reusing the browser session `tom-verify` left open. **Output in `workingLanguage`.**

## Step 1 — Load config + findings

Read `.claude/tom-dev-flow.json` → `workingLanguage`, `screenshots`, `stateDir`. Resolve `issueKey`. Read `{stateDir}/{issueKey}/findings.json`. If no finding has a `verdict` yet, suggest running `/tom-dev-flow:tom-verify {issueKey}` first (but allow proceeding if the user just wants raw annotated shots).

## Step 2 — Confirm browser session + backend

Confirm the browser from `tom-verify` is still open and logged in (re-detect `BACKEND` via ToolSearch as in tom-verify). If the session was lost, tell the user to re-run `/tom-dev-flow:tom-verify {issueKey}` (so login + state are restored) — do not try to log in here.

## Step 3 — Resolve the screenshot folder

Compute `outDir = {screenshots.rootDir}/{issueKey}-qa-verified`. Resolve `~` to `%USERPROFILE%` on Windows / `$HOME` on Unix. AskUserQuestion to confirm or override the folder. Create it (`Bash`: `mkdir -p` / PowerShell `New-Item -ItemType Directory -Force`).

## Step 4 — Annotate + capture each finding

Load the overlay helper text from `{pluginRoot}/knowledge/annotation-overlay.md` (the `drawQaOverlay` / `clearQaOverlay` functions). Overlay color is driven by `finding.verdict` — see the verdict→color map in that file. For each finding (default: those with a verdict; let the user pick a subset):

1. Make sure the relevant region is on screen (navigate / drive the component handler exactly as `tom-verify` did for that finding — reuse its technique; for state-driven findings re-apply the component state so the region is visible).
2. Inject the overlay via the backend's run-JS tool: `drawQaOverlay(<target-selector>, <label>, { verdict: finding.verdict })`. Label conventions:
   - `verdict: 'pass'` → green box, label like `"✅ FIXED: {short fix description from title/evidence}"`
   - `verdict: 'fail'` → red box, label like `"❌ STILL BROKEN: {short symptom}"`
   - `verdict: 'n/a'` → gray box, label like `"N/A: {reason}"`
   - finding with no verdict yet (user opted to snapshot anyway) → pass `{ verdict: 'pending' }` (amber)
   The function returns `{ok, color, rect}` so you can confirm it landed.
3. Screenshot the **full viewport** (NOT fullPage — the overlay is `position:fixed`, viewport-relative). Save to a temp path the MCP accepts, then copy into `outDir/{finding.id}.png`:
   - MCP backends may reject paths outside the workspace; screenshot to the workspace/temp, then `Bash cp` / PowerShell `Copy-Item` into `outDir`.
4. Inject `clearQaOverlay()` to remove the overlay (always — so overlays never leak between findings).
5. Set `finding.verifiedScreenshot = "{outDir}/{finding.id}.png"`.

The verdict-driven color means QA can instantly tell which findings are fixed (green) vs still broken (red) just by scanning the screenshot thumbnails.

## Step 5 — i18n shots (optional)

For i18n findings, optionally capture one shot per locale (switch the app language, re-render, annotate, screenshot `{id}-{locale}.png`) so QA sees each language.

## Step 6 — Write back + build the Jira paste-back summary

Edit `findings.json` with the `verifiedScreenshot` paths. Then build a comment the dev can paste into Jira, in `workingLanguage`. One line per finding: its title, a ✅/❌ from `verdict`, and the `evidence` in parentheses; then list the screenshot files. Template:

```
Đã fix + verify các issue QA:
{for each finding}: {n}/ {title} — {✅ FIXED | ❌ còn lỗi | n/a} ({evidence})
Ảnh đính kèm: {issueKey}-qa-verified/{id}.png …
```
Fill every `{...}` from that finding's fields — do not hard-code example text. List the actual screenshot files in `outDir`.

## Step 7 — Report + offer to post the comment

Print the folder path + file list + the drafted summary.

### Auto-post the comment (text) — offer it
The atlassian MCP can post a comment but has **no attachment-upload tool**, so
images must be attached by hand. Split the two:

AskUserQuestion:
1. **Đăng comment giúp tôi, ảnh tôi tự kéo vào** (Recommended) — post the
   drafted summary to Jira, then the user drags the images into that comment.
2. **Tôi tự đăng cả comment** — just print the summary; do nothing.
3. **Bỏ qua.**

If option 1: confirm the issue key, detect `mcp__mcp-atlassian__jira_add_comment`
via ToolSearch, then call it:
```
mcp__mcp-atlassian__jira_add_comment(issue_key={issueKey}, body=<drafted summary in workingLanguage>)
```
The summary lists each finding's verdict + evidence and names the screenshot
files so the reviewer knows what to attach. After posting, print the comment URL
(if returned) and:
> "Đã đăng comment vào {issueKey}. Mở comment đó và **kéo-thả** các ảnh trong `{outDir}` vào (Jira đính kèm + chèn ảnh trong vài giây)."

### Why images aren't auto-uploaded
There is no MCP tool to upload a Jira attachment, and a Markdown `![](file)` in a
comment body does not render a local file — an image must be an issue attachment
first, then referenced via Jira's `!name.png!` syntax. Doing that programmatically
needs a direct REST call (`POST /rest/api/3/issue/{key}/attachments`, header
`X-Atlassian-Token: no-check`) with a separately-configured API token, which is
out of scope for v0.1.0. Manual drag-drop is faster and never breaks on auth.
Print the exact list of files to attach so the step is one drag away.
