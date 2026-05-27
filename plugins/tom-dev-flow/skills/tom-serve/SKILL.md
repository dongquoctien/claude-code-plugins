---
name: tom-serve
description: "Helper for TomDevFlow. Detect a faster `ng serve` configuration (aot/optimization off) and the Node version the framework needs (e.g. Angular 9 needs Node 14; fails on modern Node with 'No such module: http_parser'), then offer to add a `start:fast` npm script. Does NOT edit package.json unless the user opts in. Invoke for 'speed up dev serve', 'add start:fast', '/tom-dev-flow:tom-serve'."
argument-hint: "[absolute-path-to-project-root] [--port N]"
user-invocable: true
allowed-tools: Read, Write, Edit, Glob, Bash, AskUserQuestion
---

# TomDevFlow — Serve doctor

Make the dev server start faster + on the right Node. **Output in `workingLanguage`.**

## Step 1 — Resolve project root + port

Read `.claude/tom-dev-flow.json` if present → `workingLanguage`, `projectRoot`, `devServer`. `$ARGUMENTS` may override project root and `--port`. If no config, use cwd if it has `package.json`.

## Step 2 — Run serve-doctor

```bash
node {pluginRoot}/scripts/serve-doctor.mjs --in {projectRoot} [--port {port}]
```

Capture JSON: `{ framework, frameworkMajor, currentNode, currentNodeMajor, requiredNodeMajor, nodeOk, fastConfig, existingStartFast, baseStartScript, suggestedStartFast, warnings }`.

## Step 3 — Report Node compatibility

In `workingLanguage`:
- If `nodeOk === true`: *"Node hiện tại (v{currentNode}) chạy được {framework} {frameworkMajor}."*
- If `nodeOk === false`: warn clearly — *"Node v{currentNode} có thể KHÔNG chạy `ng serve` của {framework} {frameworkMajor}. Dùng Node {requiredNodeMajor}: `nvm use {requiredNodeMajor}`."* Mention the `No such module: http_parser` symptom when relevant. See `{pluginRoot}/knowledge/node-version-matrix.md`.

## Step 4 — Report fast-serve options

- If `existingStartFast` is set: *"Đã có script `start:fast` rồi:"* show it. Nothing to add — stop after Step 3+4.
- Else if `fastConfig` is set: *"Có sẵn build config nhanh `{fastConfig}` (aot/optimization off)."* The suggested script uses it.
- Else: the suggested script adds the dev-fast flags directly.

Show `suggestedStartFast` verbatim.

## Step 5 — Offer to add the script (ASK FIRST)

If `suggestedStartFast` is non-null, AskUserQuestion:
1. **Thêm `start:fast` vào package.json** — edit `package.json` `scripts` to add `"start:fast": "{suggestedStartFast}"`. Only then `Edit` the file. Confirm afterwards.
2. **Chỉ in ra, tôi tự thêm** (Recommended default) — print it, do nothing.
3. **Bỏ qua.**

Never edit `package.json` without an explicit pick of option 1.

## Step 6 — Persist detected values to config (optional)

If a `.claude/tom-dev-flow.json` exists and `requiredNodeMajor`/`fastConfig` aren't recorded there, offer to update `devServer.requiredNodeMajor` + `devServer.fastConfig` (and `startCommand: "npm run start:fast"` if the user added the script). Edit only on confirmation.

## Step 7 — Report

Print the final state: which Node to use, the `start:fast` command (added or suggested), and:
> "Sẵn sàng. Chạy (Node {requiredNodeMajor}): `npm run start:fast` rồi `/tom-dev-flow:tom-verify`."
