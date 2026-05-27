# Browser MCP tools — Playwright vs Chrome DevTools

`tom-verify` and `tom-snapshot` work with either backend. Detect which is
available at runtime (the tools are deferred — use ToolSearch), let the user
pick (default = `config.browser.preferredBackend`, Playwright recommended), and
dispatch via this table.

| Action | Playwright | Chrome DevTools |
|---|---|---|
| Navigate | `mcp__playwright__browser_navigate({url})` | `mcp__chrome-devtools__navigate_page({url})` or `new_page({url})` |
| Run JS in page | `mcp__playwright__browser_evaluate({function, args})` | `mcp__chrome-devtools__evaluate_script({function})` |
| Screenshot (viewport) | `mcp__playwright__browser_take_screenshot({filename, type:'png'})` | `mcp__chrome-devtools__take_screenshot({filePath})` |
| A11y snapshot | `mcp__playwright__browser_snapshot()` → `.md` | `mcp__chrome-devtools__take_snapshot()` → `.txt` |
| Dismiss stray dialog | `mcp__playwright__browser_handle_dialog({accept:false})` | `mcp__chrome-devtools__handle_dialog({accept:false})` |
| Tabs / pages | `mcp__playwright__browser_tabs` | `mcp__chrome-devtools__list_pages` / `select_page` |

## Detection (ToolSearch)
- Playwright present if `mcp__playwright__browser_navigate` resolves.
- Chrome DevTools present if `mcp__chrome-devtools__navigate_page` resolves.
- Neither → stop with install guidance.

## Install (offer when neither detected)
PowerShell:
```powershell
claude mcp add playwright -- npx -y "@playwright/mcp@latest"; npx playwright install chromium
```
Unix:
```bash
claude mcp add playwright -- npx -y "@playwright/mcp@latest"
npx playwright install chromium
```

## Screenshot path constraint
Both backends may reject paths outside the workspace/allowed roots. Screenshot
to a path the MCP accepts (workspace or temp), then copy into the QA folder
(`Bash cp` / PowerShell `Copy-Item`). On Windows resolve `~/Downloads` →
`%USERPROFILE%\Downloads`.

## Session reuse
`tom-verify` leaves the logged-in browser open; `tom-snapshot` reuses it. Do not
open a new page/context between them or you lose the login. If the session was
lost, re-run `tom-verify` (which re-does the login pause) rather than logging in
from `tom-snapshot`.

## Stuck file-chooser recovery (Playwright)
If a `[File chooser]` modal state appears, every other tool call fails until it's
cleared. Clear with `mcp__playwright__browser_file_upload({paths:[]})` once per
stuck chooser (they queue). Prevent them entirely by never injecting into
`<input type=file>` — see `angular-runtime-introspection.md`.
