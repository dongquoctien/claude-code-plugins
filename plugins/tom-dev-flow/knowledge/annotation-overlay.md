# Annotation overlay — colored box + label for QA findings

Both `tom-verify` and `tom-snapshot` inject this JS into the page (via the
backend's run-JS tool — `mcp__playwright__browser_evaluate` or
`mcp__chrome-devtools__evaluate_script`) to draw a colored box + label around
the region a QA finding refers to.

- `tom-verify` draws a **pending (amber)** overlay while reading state, then
  replaces it with a **verdict-colored** overlay so the user watching the
  browser can see what was checked, then clears it before moving to the next
  finding. No screenshot at this phase.
- `tom-snapshot` draws the verdict-colored overlay, screenshots the **viewport**,
  and removes the overlay.

## Verdict → color map (use everywhere)

| Verdict | Color | Hex | When |
|---|---|---|---|
| `pending` | amber | `#f59e0b` | tom-verify is mid-check, no verdict yet |
| `fail` | red | `#e11d48` | finding reproduces — bug still present |
| `pass` | green | `#16a34a` | finding fixed / verified |
| `n/a` | gray | `#9ca3af` | finding not applicable to this area/repo |

Call `drawQaOverlay(selector, label, { verdict: 'pass' })` and the helper picks
the color. Explicit `color` in opts still wins if you need to override.

## Why viewport, not fullPage
The overlay is `position: fixed` → it's anchored to the viewport, not the
document. Screenshot the **viewport** (`browser_take_screenshot` without
`fullPage`). A `fullPage` shot would misplace a fixed overlay.

## drawQaOverlay — inject before screenshot

```js
(selector, labelText, opts) => {
  const VERDICT_COLORS = {
    pending: '#f59e0b',
    fail:    '#e11d48',
    pass:    '#16a34a',
    'n/a':   '#9ca3af'
  };
  const o = Object.assign({ pad: 5, fontPx: 13 }, opts || {});
  const color = o.color || VERDICT_COLORS[o.verdict] || VERDICT_COLORS.fail;
  const rgb = {
    '#f59e0b': '245,158,11',
    '#e11d48': '225,29,72',
    '#16a34a': '22,163,74',
    '#9ca3af': '156,163,175'
  }[color] || '225,29,72';

  // idempotent — clear any previous overlay first
  document.querySelectorAll('[data-qa-overlay]').forEach((n) => n.remove());

  const el = typeof selector === 'string' ? document.querySelector(selector) : selector;
  if (!el) return { ok: false, reason: 'target not found: ' + selector };

  const r = el.getBoundingClientRect();

  const box = document.createElement('div');
  box.setAttribute('data-qa-overlay', '');
  Object.assign(box.style, {
    position: 'fixed',
    left: (r.left - o.pad) + 'px',
    top: (r.top - o.pad) + 'px',
    width: (r.width + o.pad * 2) + 'px',
    height: (r.height + o.pad * 2) + 'px',
    border: '3px solid ' + color,
    borderRadius: '10px',
    boxShadow: '0 0 0 3px rgba(' + rgb + ',0.18)',
    pointerEvents: 'none',
    zIndex: '2147483647'
  });

  const label = document.createElement('div');
  label.setAttribute('data-qa-overlay', '');
  label.textContent = labelText;
  Object.assign(label.style, {
    position: 'fixed',
    left: (r.left - o.pad) + 'px',
    top: Math.max(0, r.top - o.pad - (o.fontPx + 11)) + 'px',
    background: color,
    color: '#fff',
    font: '600 ' + o.fontPx + 'px system-ui, sans-serif',
    padding: '3px 9px',
    borderRadius: '5px',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    zIndex: '2147483647'
  });

  document.body.appendChild(box);
  document.body.appendChild(label);
  return { ok: true, color: color, rect: { x: r.left, y: r.top, w: r.width, h: r.height } };
}
```

Call shape (Playwright): `browser_evaluate` with this function and args
`[selector, label, { verdict: 'pass' }]` (or `{ verdict: 'pending' }` for the
mid-verify overlay). The function returns `{ok, color, rect}` — confirm
`ok:true` before screenshotting / before reading state.

## clearQaOverlay — always run after the screenshot

```js
() => { document.querySelectorAll('[data-qa-overlay]').forEach((n) => n.remove()); return true; }
```

## Label conventions
- Use a short, QA-readable label naming the FIX for that finding, derived from
  its title/evidence, e.g. `"FIXED: tooltip fully visible"`,
  `"FIXED: error area hidden when valid"`.
- Drive the color from the **verdict** (see table above), not the severity —
  what QA cares about in the screenshot is whether the bug still reproduces, not
  how the original ticket was triaged.
- `tom-verify` (live, no screenshot): draw `verdict: 'pending'` (amber) while
  reading state, then replace with the final verdict color so the user
  watching the browser sees the result. Clear before the next finding.
- `tom-snapshot` (screenshot): draw with the finding's final `verdict`. Pass
  an explicit `color: '#xxxxxx'` in opts only when you need to override the
  map (rare).

## Choices that matter
- `position: fixed` + `getBoundingClientRect()` → viewport-relative, correct for
  a viewport screenshot.
- `pointerEvents: 'none'` → overlay never intercepts clicks.
- `z-index: 2147483647` → above modals/headers.
- `data-qa-overlay` marker → reliable idempotent removal across multiple findings
  (never leak an overlay into the next finding's shot).
