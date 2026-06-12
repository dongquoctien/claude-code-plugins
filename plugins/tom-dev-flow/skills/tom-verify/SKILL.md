---
name: tom-verify
description: "Phase 3 of TomDevFlow. Start/confirm the dev server, pause for the user to log in manually, then verify each QA finding from findings.json against the running app via Playwright (preferred) or Chrome DevTools MCP — reading DOM/computed styles or driving Angular component handlers directly. Marks each finding pass/fail with evidence. Keeps the browser session open so /tom-dev-flow:tom-snapshot can reuse the login. Invoke for 'verify QA findings', '/tom-dev-flow:tom-verify ABC-1234'."
argument-hint: "<JIRA-KEY> [area]"
user-invocable: true
allowed-tools: Read, Write, Edit, Glob, Grep, Bash, AskUserQuestion
---

# TomDevFlow — Verify findings

Verify each finding in `findings.json` against the running app. **Output in `workingLanguage`. Do NOT close the browser at the end** — `tom-snapshot` reuses the logged-in session.

## Step 1 — Load config + findings

Read `.claude/tom-dev-flow.json` → `workingLanguage`, `devServer`, `browser.preferredBackend`, `screenshots`, `repos[]`, `stateDir`.
Resolve `issueKey` from `$ARGUMENTS`. Read `{stateDir}/{issueKey}/findings.json`. If missing, stop: *"Chưa có findings — chạy `/tom-dev-flow:tom-read {issueKey}` trước."*

`$ARGUMENTS` second token (optional) = area (e.g. `hotel`) when running a multi-repo issue.

## Step 2 — Detect browser MCP backend

The browser MCP tools are deferred — use ToolSearch to detect:
- Playwright: `mcp__playwright__browser_navigate`, `browser_evaluate`, `browser_take_screenshot`, `browser_snapshot`, `browser_handle_dialog`
- Chrome DevTools: `mcp__chrome-devtools__navigate_page`, `evaluate_script`, `take_screenshot`, `take_snapshot`, `handle_dialog`

AskUserQuestion to confirm backend (default `browser.preferredBackend`, Playwright Recommended). Gray out a backend whose tools aren't detected. If neither is installed, stop with install guidance (PowerShell + Unix):
```powershell
claude mcp add playwright -- npx -y "@playwright/mcp@latest"; npx playwright install chromium
```
Bind `BACKEND`.

### Backend dispatch table (use throughout)
| Action | Playwright | Chrome DevTools |
|---|---|---|
| Navigate | `mcp__playwright__browser_navigate(url)` | `mcp__chrome-devtools__navigate_page(url)` / `new_page(url)` |
| Run JS | `mcp__playwright__browser_evaluate(function)` | `mcp__chrome-devtools__evaluate_script(function)` |
| Screenshot (viewport) | `mcp__playwright__browser_take_screenshot(filename, type:'png')` | `mcp__chrome-devtools__take_screenshot(filePath)` |
| Dismiss stray dialog | `mcp__playwright__browser_handle_dialog(accept:false)` | `mcp__chrome-devtools__handle_dialog(accept:false)` |

## Step 3 — Confirm / start the dev server

AskUserQuestion:
1. **Đang chạy rồi — dùng {devServer.url}** (Recommended)
2. **Khởi động giúp tôi (nền)** — run `{devServer.startCommand}` in background. **First** re-check Node: if `requiredNodeMajor` is set and the current shell Node differs, warn: *"Cần `nvm use {requiredNodeMajor}` trước (Angular cũ lỗi `http_parser` trên Node mới)."* and let the user start it themselves.
3. **Dùng start:fast** — point to `/tom-dev-flow:tom-serve` first.

Navigate to `{devServer.url}` (use the area's URL from `repos[]` if an area was given). If the app redirects to a login page, go to Step 4.

## Step 4 — Login pause (NEVER automate)

This is a **stop-and-wait**, not credential entry. Print (in `workingLanguage`):
> "Đã mở {url} và tới màn đăng nhập. Vui lòng tự đăng nhập trong cửa sổ trình duyệt, rồi mở đúng màn/modal liên quan tới các finding (theo gợi ý trong `verifyHint`). Tôi KHÔNG nhập thông tin đăng nhập."

Then AskUserQuestion:
1. **Đã đăng nhập + mở màn — tiếp tục** (Recommended)
2. **Mở lại trang đăng nhập**
3. **Hủy**

Never type credentials, never store them, never write them to any file. Keep the same browser session for the rest of this skill AND for `tom-snapshot`.

## Step 5 — Verify each finding

Load the overlay helper text from `{pluginRoot}/knowledge/annotation-overlay.md`
(the `drawQaOverlay` / `clearQaOverlay` functions). Color comes from the
finding's verdict: `pending` (amber) while reading, then `fail`/`pass`/`n/a`.

For each `finding` in `findings.json` (respect `appliesTo`/area scoping):

1. Re-read the `verifyHint`. Navigate/interact only as needed so the target region is in the viewport.
2. **Draw the pending overlay** — call `drawQaOverlay(<target-selector>, "Verifying: {finding.title}", { verdict: 'pending' })` via the backend's run-JS tool. Confirm `ok:true`; if `ok:false` the selector is wrong — fix it before reading state (an unfindable element makes any verdict meaningless). The amber box tells the user watching the browser exactly what is being checked.
3. Choose the verification technique:

   **(a) DOM / computed-style** — for layout, visibility, text, border, i18n findings. `browser_evaluate` a function that reads the relevant element's text / `getComputedStyle` / bounding rect, returns a small JSON. Example checks: tooltip not clipped (`getBoundingClientRect().top >= header.bottom` or `z-index`), no red border (`getComputedStyle(el).borderColor`), per-locale rendered text. **Read the underlying element, not the overlay** — the overlay has `data-qa-overlay` and `pointer-events:none`, but use the same selector you passed to `drawQaOverlay` to avoid confusion.

   **(b) Component/runtime handler (preferred for state-driven findings)** — drive a framework component to a state (e.g. "error region must hide when condition X", or simulating a rejected input) WITHOUT real interaction. For Angular, use `window.ng.getComponent(el)` + a public handler + `window.ng.applyChanges(comp)`, then read the rendered DOM. Discover the real selector/handler/child-selectors from the finding's `verifyHint`, a DOM snapshot, or the source — they are project-specific. Full patterns + the i18n-instance trick: `{pluginRoot}/knowledge/angular-runtime-introspection.md`. Shape:
   ```js
   () => {
     const el = document.querySelector('<COMPONENT_SELECTOR>'); // the component host
     const comp = window.ng.getComponent(el);
     comp.<HANDLER>(/* payload reaching the target state */);
     window.ng.applyChanges(comp);
     const region = document.querySelector('<COMPONENT_SELECTOR> <RESULT_SELECTOR>');
     return { rendered: !!region, text: region && region.textContent?.trim() };
   }
   ```
   **Hard rule (lesson learned):** for file-upload findings, NEVER inject into `<input type=file>` or call `browser_file_upload` — it accumulates stuck file-chooser modals in Playwright MCP. Drive the component handler instead. If a stray file-chooser appears, dismiss it via the dialog tool from the dispatch table.
   If driving a handler made the target region disappear/move, re-run `drawQaOverlay` on the post-state region (still `verdict: 'pending'`) so the box tracks what you're actually reading.

4. Decide verdict `pass` / `fail` / `n/a` and capture short `evidence` (the value you read, e.g. `header="2 images not accepted:"`, `borderColor=rgb(229,231,235)`).
5. **Redraw with the verdict color** — call `drawQaOverlay(<target-selector>, "{✅ PASS | ❌ FAIL | N/A}: {finding.title}", { verdict: '<verdict>' })`. This replaces the amber box with green/red/gray so the user sees the result on screen. Pause briefly (a single `browser_wait_for` ≤ 500ms is fine if the backend supports it) so the user can see the color flip before the next finding.
6. **Clear the overlay** — `clearQaOverlay()` before moving on. Always clear, even on `fail`/`n/a` — overlay leak between findings is the main bug this phase has to avoid.

7. **i18n findings**: switch the app language across each required locale and read the rendered text per locale. Redraw the overlay per locale if the element re-renders. Watch the case-sensitive locale-key + plural trap (`EN` vs `en`) — record the exact rendered string per locale as evidence.

8. **Multi-repo findings** (`appliesTo` length > 1): verify against the currently-running area, write into `perRepoVerdict[area]`. After the loop, AskUserQuestion whether to re-run against the other area's URL.

## Step 6 — Write verdicts back

Edit `{stateDir}/{issueKey}/findings.json`: set each finding's `verdict`, `evidence` (and `perRepoVerdict` where applicable). Do not touch `verifiedScreenshot` (that's `tom-snapshot`).

## Step 7 — Report + hand off (keep browser open)

Print a table in `workingLanguage`: id · title · verdict · evidence. Then:
> "Đã verify {N} finding ({pass} pass / {fail} fail). Trình duyệt vẫn mở + đã đăng nhập. Chạy `/tom-dev-flow:tom-snapshot {issueKey}` để chụp ảnh khoanh đỏ gửi QA."

Do NOT close the browser.
