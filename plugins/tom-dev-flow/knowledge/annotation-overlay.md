# Annotation overlay — red box + label for QA screenshots

`tom-snapshot` injects this JS into the page (via the backend's run-JS tool —
`mcp__playwright__browser_evaluate` or `mcp__chrome-devtools__evaluate_script`)
to draw a red box + label around the region a QA finding refers to, screenshots
the **viewport**, then removes the overlay.

## Why viewport, not fullPage
The overlay is `position: fixed` → it's anchored to the viewport, not the
document. Screenshot the **viewport** (`browser_take_screenshot` without
`fullPage`). A `fullPage` shot would misplace a fixed overlay.

## drawQaOverlay — inject before screenshot

```js
(selector, labelText, opts) => {
  const o = Object.assign(
    { color: '#e11d48', pad: 5, fontPx: 13, id: '__qaOverlay' },
    opts || {}
  );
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
    border: '3px solid ' + o.color,
    borderRadius: '10px',
    boxShadow: '0 0 0 3px rgba(225,29,72,0.18)',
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
    background: o.color,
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
  return { ok: true, rect: { x: r.left, y: r.top, w: r.width, h: r.height } };
}
```

Call shape (Playwright): `browser_evaluate` with this function and args
`[selector, label]`. The function returns `{ok, rect}` — confirm `ok:true`
before screenshotting.

## clearQaOverlay — always run after the screenshot

```js
() => { document.querySelectorAll('[data-qa-overlay]').forEach((n) => n.remove()); return true; }
```

## Label conventions
- Use a short, QA-readable label naming the FIX for that finding, derived from
  its title/evidence, e.g. `"FIXED: tooltip fully visible"`,
  `"FIXED: error area hidden when valid"`.
- Green (`#16a34a`) for "verified pass" callouts; red (`#e11d48`, default) to
  mirror how QA circled the original problem region.
- Pass `{ color: '#16a34a' }` in `opts` to switch to green.

## Choices that matter
- `position: fixed` + `getBoundingClientRect()` → viewport-relative, correct for
  a viewport screenshot.
- `pointerEvents: 'none'` → overlay never intercepts clicks.
- `z-index: 2147483647` → above modals/headers.
- `data-qa-overlay` marker → reliable idempotent removal across multiple findings
  (never leak an overlay into the next finding's shot).
