# Angular runtime introspection — verify without flaky UI interaction

To verify a QA finding that depends on a component being in a particular state
(e.g. "ErrorArea must hide when all files pass", or "simulate a rejected upload
and check the message"), drive the component's handler directly instead of
clicking through the real UI. This is faster, deterministic, and avoids the
file-chooser trap below.

Requires a dev build (Angular debug tooling on `window.ng`). `tom-verify`'s
`start:fast` config keeps `optimization` off, so `window.ng` is present.

Replace the placeholders below with the real selectors/handlers/keys for the
component under test (find them from the finding's `verifyHint`, a DOM snapshot,
or the project source):
- `<COMPONENT_SELECTOR>` — the component's host element, e.g. `app-<feature>`.
- `<HANDLER>(...)` — a public method the real flow calls to reach the target state.
- `<RESULT_SELECTOR>` / `<RESULT_CHILD_SELECTOR>` — DOM the state renders.
- `<I18N_KEY>` — the translation key a finding is about.

## Get the component instance

```js
() => {
  const el = document.querySelector('<COMPONENT_SELECTOR>'); // the component's host element
  const comp = window.ng.getComponent(el);
  return comp ? Object.keys(comp).slice(0, 30) : 'no component'; // discover handlers/inputs
}
```

## Drive a state + assert

```js
() => {
  const el = document.querySelector('<COMPONENT_SELECTOR>');
  const comp = window.ng.getComponent(el);

  // call a handler the same way the real flow would (args depend on the component)
  comp.<HANDLER>(/* payload reaching the target state */);
  window.ng.applyChanges(comp); // flush change detection (OnPush-safe)

  // now read the rendered DOM to assert
  const region = document.querySelector('<COMPONENT_SELECTOR> <RESULT_SELECTOR>');
  const text = region && region.textContent?.trim();
  const items = Array.from(region?.querySelectorAll('<RESULT_CHILD_SELECTOR>') || [])
    .map((n) => n.innerText.replace(/\s+/g, ' ').trim());
  return { rendered: !!region, text, items };
}
```

To verify "hide X when condition Y", call the handler that should hide it (e.g.
a clear/reset method), `applyChanges`, then assert the region is **gone**
(`document.querySelector('<RESULT_SELECTOR>') === null`).

## Reading the i18next instance at runtime (for i18n findings)

When a component injects an i18n pipe (e.g. `angular-i18next`'s `I18NextPipe`),
reach the instance through it. Field names vary by project — discover them with
`Object.keys(comp)` first:

```js
() => {
  const el = document.querySelector('<COMPONENT_SELECTOR>');
  const comp = window.ng.getComponent(el);
  const svc = comp.<I18N_PIPE_FIELD>.translateI18Next;  // adjust to the project's pipe field
  const i18n = svc.i18next || svc;
  // NOTE: some apps use UPPERCASE locale codes (e.g. EN/KO/JA/VI/ZH); others use
  // iso (en/ko/...). getFixedT with the wrong casing falls back to the default
  // language — use the app's ACTUAL casing (check i18n.languages).
  return (i18n.languages || ['en']).reduce((o, l) => {
    o[l] = i18n.getFixedT(l)('<I18N_KEY>', { count: 2 });
    return o;
  }, {});
}
```

Plural gotcha: i18next plural rules key off ISO codes (`en`). If an app uses
UPPERCASE locale codes (`EN`), pluralization silently won't resolve — a
`count`/`count_plural` pair renders the singular for every number. Record the
exact rendered string per locale as evidence; flag the singular/plural miss.

## HARD RULE — never inject into `<input type=file>`

Setting `input.files` + dispatching `change`, or calling `browser_file_upload`,
accumulates **stuck file-chooser modals** in Playwright MCP — every subsequent
tool call then fails with "does not handle the modal state", and you have to
clear them one by one. For any file-upload finding, drive the component handler
(above) to reach the post-upload state. If a stray file-chooser appears anyway,
dismiss it with the backend's `handle_dialog(accept:false)`.
