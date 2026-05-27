---
name: tom-read
description: "Phase 1 of TomDevFlow. Fetch a Jira issue + its QA comment + attached images via mcp-atlassian, then delegate to the qa-issue-parser agent to produce a structured findings.json the verify/snapshot skills consume. Invoke for prompts like 'read QA issue ABC-1234', '/tom-dev-flow:tom-read ABC-123', 'đọc issue QA'."
argument-hint: "<JIRA-KEY-or-number> [comment-id]"
user-invocable: true
allowed-tools: Read, Write, Glob, Grep, Bash, Task, AskUserQuestion
---

# TomDevFlow — Read Jira QA issue

Turn a Jira QA comment into `findings.json`. **Output in `workingLanguage`.**

## Step 1 — Load config

Read `{projectRoot}/.claude/tom-dev-flow.json` (look in cwd `.claude/` first). If missing, stop: *"Chạy `/tom-dev-flow:tom-init` trước."* Bind `workingLanguage`, `jira.projectKey`, `jira.commentLimit`, `stateDir`, `repos[]`.

## Step 2 — Resolve issue key

`$ARGUMENTS` first token → issue key.
- If it matches `^[A-Z][A-Z0-9_]+-\d+$`, use as-is.
- If it's a bare number and `jira.projectKey` is set → `{projectKey}-{number}`.
- Else stop: *"Thiếu Jira key (vd ABC-1234)."*

Second token (optional) → a specific comment id to use as the QA comment.

## Step 3 — Check MCP availability

The atlassian MCP tools are deferred. Use ToolSearch to confirm `mcp__mcp-atlassian__jira_get_issue` and `mcp__mcp-atlassian__jira_get_issue_images` are available. If not, stop with install guidance: *"MCP atlassian chưa kết nối — bật server `mcp-atlassian` rồi chạy lại."*

## Step 4 — Fetch the issue

Call `mcp__mcp-atlassian__jira_get_issue(issue_key, comment_limit={jira.commentLimit})`. Capture `summary`, `status`, `comments[]`.

### Pick the QA comment
- If a comment id was passed in Step 2, use that one.
- Else if exactly one comment looks like a QA findings list (numbered items `1/ 2/ …`, words like "fix/issue/failed/please"), use it.
- Else AskUserQuestion: list the last few comments (author + first line + id) and ask which is the QA comment.

## Step 5 — Fetch attached images

Call `mcp__mcp-atlassian__jira_get_issue_images(issue_key)`. These come back as inline images. Look at each one and note (a) what region it highlights / what's circled, (b) any visible text, (c) which numbered QA item it sits next to.

## Step 6 — Write the bundle for the agent

Create `{projectRoot}/{stateDir}/{issueKey}/bundle/`:
- `issue.json` — the issue result (summary + comments).
- `qa-comment.txt` — the chosen comment's raw body.
- `qa-comment-meta.json` — `{ id, author, created }`.
- `images-index.json` — `[{ file, filename, caption }]` describing each fetched image and the item it illustrates. (If the MCP returns image bytes you can save, write them to `images/att-N.png`; otherwise record your description + the Jira attachment filename so the agent and `tom-snapshot` can reference them.)

## Step 7 — Delegate to qa-issue-parser

Use the `Task` tool to launch the **qa-issue-parser** subagent. Pass:
```
issueKey:        {issueKey}
workingLanguage: {workingLanguage}
bundleDir:       {projectRoot}/{stateDir}/{issueKey}/bundle
knownRepos:      {repos[].name}    # e.g. ["hotel","room"]
outputPath:      {projectRoot}/{stateDir}/{issueKey}/findings.json
```

The agent writes `findings.json` (conforming to `findings.schema.json`) and returns a short summary.

## Step 8 — Render findings.md + report

Read the `findings.json` the agent wrote. Also write a human-readable `{stateDir}/{issueKey}/findings.md` (table: id · title · severity · appliesTo · #screenshots). Print the summary in `workingLanguage`, then:

> "Đã trích {N} finding cho {issueKey}. Sau khi code xong, chạy `/tom-dev-flow:tom-verify {issueKey}` để kiểm tra."

Flag any finding the agent was unsure how to split.
