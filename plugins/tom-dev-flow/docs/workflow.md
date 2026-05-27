# TomDevFlow — workflow

A dev-facing QA-verification loop: read a Jira QA comment, verify each finding in
a running app via browser MCP, and produce red-annotated screenshots to paste
back into Jira. **It does not generate fix code** — the developer codes the fix
between `tom-read` and `tom-verify`.

```
tom-init   (once per project)
   │  writes .claude/tom-dev-flow.json (dev URL, Jira key, screenshot dir, repos[])
   ▼
tom-read  ABC-1234
   │  mcp-atlassian: jira_get_issue(comment_limit) + jira_get_issue_images
   │  → qa-issue-parser agent → {stateDir}/ABC-1234/findings.json (+ findings.md)
   ▼
[ developer codes the fix — OUT OF SCOPE ]
   ▼
tom-verify ABC-1234                         (browser stays open ─┐)
   │  confirm/start dev server (tom-serve helps)                │
   │  PAUSE → user logs in manually → "continue"                │
   │  per finding: DOM/computed-style OR window.ng.getComponent │
   │  write verdict + evidence back to findings.json            │
   ▼                                                            │
tom-snapshot ABC-1234    ◄───────reuses the logged-in session───┘
   │  per finding: drawQaOverlay (red box+label) → viewport screenshot
   │  → {screenshots.rootDir}/ABC-1234-qa-verified/f-01.png
   │  build the summary → offer to post it via jira_add_comment
   ▼
(developer drag-drops the images into the posted Jira comment)

tom-serve  (anytime)  — faster ng serve config + correct Node version + start:fast
```

## Skills

| Skill | Phase | Agent/Script | Key user prompts |
|---|---|---|---|
| `tom-init` | setup | `serve-doctor.mjs` | workingLanguage, dev URL, Jira key, screenshot dir, repos |
| `tom-read` | 1 read | `qa-issue-parser` agent | which comment is QA; multi-repo disambiguation |
| `tom-verify` | 3 verify | inline (browser MCP) | server start, **login pause**, backend, area |
| `tom-snapshot` | 4 screenshot | inline (overlay JS) | screenshot folder; offer to auto-post comment (`jira_add_comment`) — images attached by hand |
| `tom-serve` | helper | `serve-doctor.mjs` | confirm before adding `start:fast` |

## Invariants
- **Verification only** — no fix codegen.
- **Never automate login** — pause and let the user authenticate; never store credentials.
- **Keep the browser session** from `tom-verify` into `tom-snapshot`.
- **Never inject `<input type=file>`** — drive component handlers (see `knowledge/angular-runtime-introspection.md`).
- **Agent has no MCP** — `tom-read` does the mcp-atlassian calls and hands the agent a file bundle.
- **workingLanguage** governs user-facing strings; identifiers/paths stay English.
