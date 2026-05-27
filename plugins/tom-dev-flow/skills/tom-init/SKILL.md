---
name: tom-init
description: "Use this to set up TomDevFlow in a project for the first time, or when the user runs /tom-dev-flow:tom-init. Detects the dev-serve story (framework, required Node version, fast build config) and writes .claude/tom-dev-flow.json with the dev URL, Jira project key, screenshot folder, and optional multi-repo map. Invoke for prompts like 'set up tom-dev-flow', 'init QA verify'."
argument-hint: "[absolute-path-to-project-root]"
user-invocable: true
allowed-tools: Read, Write, Edit, Glob, Bash, AskUserQuestion
---

# TomDevFlow — Init

Set up the plugin for one project. End state: a valid `.claude/tom-dev-flow.json` inside the project root. **All user-facing output is in `workingLanguage` (default `vi`); identifiers/paths stay English.**

## Step 1 — Resolve project root

`$ARGUMENTS` is optional:
- If provided, it MUST be an absolute path to a project directory containing `package.json`. Verify with `Read {projectRoot}/package.json`; if missing, stop: *"Không tìm thấy package.json tại {path}."*
- If empty, use the current working directory if `./package.json` exists; otherwise ask (AskUserQuestion): *"Đường dẫn tuyệt đối tới project?"*

Bind `projectRoot`.

## Step 2 — Detect existing config

If `{projectRoot}/.claude/tom-dev-flow.json` exists, read it and ask (AskUserQuestion):
1. **Giữ nguyên (Recommended)** — print current config, stop.
2. **Dò lại + ghi đè** — continue.
3. **Sửa một field** — ask which, edit, stop.

## Step 3 — Working language

AskUserQuestion: *"Ngôn ngữ hiển thị của skill? (vi / en / ko)"* — default `vi`. Bind `workingLanguage`. All output below is in `workingLanguage`.

## Step 4 — Run serve-doctor

```bash
node {pluginRoot}/scripts/serve-doctor.mjs --in {projectRoot}
```

Capture stdout JSON: `{ framework, frameworkMajor, currentNode, requiredNodeMajor, nodeOk, fastConfig, suggestedStartFast, baseStartScript, warnings }`.

Show a concise summary, then if `nodeOk === false`, warn loudly (in `workingLanguage`): the current Node won't run the dev server; suggest `nvm use {requiredNodeMajor}` before `tom-verify`.

## Step 5 — Gather config via AskUserQuestion

Bundle the questions that aren't already known:

1. **Dev server URL** — default from existing config or `http://localhost:{port}`; confirm/override.
2. **Start command** — offer: the detected `start:fast` if present, else `baseStartScript`, else "tôi tự chạy". (Do NOT add scripts here — that's `tom-serve`.)
3. **Jira project key** — e.g. `ABC` (so a bare issue number resolves to `ABC-<n>`). Optional.
4. **Screenshot root** — default `~/Downloads`; confirm/override.
5. **Multi-repo?** — ask if findings target multiple areas (e.g. hotel/room). If yes, collect `repos[]` as `{name,url}` pairs (free-text; can be edited later).

## Step 6 — Write config

Write `{projectRoot}/.claude/tom-dev-flow.json`. Only include fields the user provided; do NOT add nulls. JSON only, no comments.

Example shape (fill values from this project — these are placeholders, not
defaults to copy verbatim):

```json
{
  "$schema": "https://raw.githubusercontent.com/dongquoctien/claude-code-plugins/main/plugins/tom-dev-flow/schemas/config.schema.json",
  "version": 1,
  "workingLanguage": "vi",
  "projectRoot": "{projectRoot}",
  "stateDir": "docs/tom-dev-flow",
  "jira": { "mcpServer": "mcp-atlassian", "projectKey": "<PROJECT-KEY>", "commentLimit": 20 },
  "devServer": { "url": "http://localhost:<port>", "startCommand": "<start command, e.g. npm start>", "fastConfig": "<fast build config name, if any>", "requiredNodeMajor": <detected by serve-doctor> },
  "browser": { "preferredBackend": "playwright" },
  "screenshots": { "rootDir": "~/Downloads", "viewport": { "width": 1440, "height": 900 } },
  "repos": [{ "name": "<area>", "url": "http://localhost:<port>" }]
}
```

Omit `jira.projectKey`, `devServer.fastConfig`, `repos`, etc. when the user
didn't provide them — they are optional. `requiredNodeMajor`/`fastConfig` come
from the serve-doctor output in Step 4.

## Step 7 — Report next step

Print (in `workingLanguage`):
> "Đã tạo `.claude/tom-dev-flow.json`. Tiếp theo: `/tom-dev-flow:tom-read {projectKey}-<số>` để đọc issue QA."
