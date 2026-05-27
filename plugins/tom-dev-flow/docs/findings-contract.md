# findings.json contract

`qa-issue-parser` writes it (Phase 1); `tom-verify` fills verdicts (Phase 3);
`tom-snapshot` fills screenshot paths (Phase 4). Schema:
`schemas/findings.schema.json`. Lives at `{stateDir}/{issueKey}/findings.json`.

```jsonc
{
  "issueKey": "ABC-1234",
  "summary": "<issue summary>",
  "qaCommentId": "<comment-id>",
  "source": { "bundleDir": "docs/tom-dev-flow/ABC-1234/bundle" },
  "findings": [
    {
      "id": "f-01",                         // f-01, f-02 … in comment order
      "title": "Tooltip hidden behind modal header",
      "description": "1/ Tooltip is hidden", // QA's verbatim words
      "severity": "P2",                      // P0|P1|P2|P3|unknown
      "appliesTo": ["hotel", "room"],        // [] if single/unspecified
      "screenshots": ["images/att-1.png"],   // QA-attached evidence
      "verifyHint": "Open Photo tab → hover the (i) help icon; tooltip must be fully visible.",
      "verdict": null,                        // null → pass|fail|n/a   (tom-verify)
      "evidence": null,                       // DOM/computed-style or ng-state note (tom-verify)
      "verifiedScreenshot": null,             // path of annotated shot (tom-snapshot)
      "perRepoVerdict": { "hotel": "pass" }   // optional, when appliesTo has >1 area
    }
  ]
}
```

## Field ownership
| Field | Written by |
|---|---|
| issueKey, summary, qaCommentId, source, findings[].{id,title,description,severity,appliesTo,screenshots,verifyHint} | `qa-issue-parser` (Phase 1) |
| findings[].verdict, findings[].evidence, findings[].perRepoVerdict | `tom-verify` (Phase 3) |
| findings[].verifiedScreenshot | `tom-snapshot` (Phase 4) |

## Verdict semantics
- `pass` — fix confirmed in the running app, with `evidence`.
- `fail` — still broken; `evidence` says how.
- `n/a` — can't verify in-app (e.g. needs backend/Phase-2, or out of scope).
- multi-repo: a finding is fully verified only when every `appliesTo` area has a
  verdict in `perRepoVerdict`.
