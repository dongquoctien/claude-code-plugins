# Node version matrix for `ng serve` (dev runtime)

The Angular CLI dev-server depends on `websocket-driver`, which calls
`process.binding('http_parser')`. That internal binding was removed in modern
Node, so older Angular fails to start the dev server on too-new Node with:

```
An unhandled exception occurred: No such module: http_parser
```

`serve-doctor.mjs` reads `@angular/core` (or `@angular/cli`) from package.json,
maps the major to a known-good Node major, and compares to the running Node.

| Angular major | Use Node major |
|---|---|
| 8 | 12 |
| 9, 10, 11, 12 | **14** |
| 13, 14 | 16 |
| 15, 16, 17 | 18 |
| 18, 19 | 20 |

(Conservative mapping for the **dev-server runtime**, not the build. A newer
Node within ~2 majors of the target often still serves; `serve-doctor` flags
anything beyond that.)

## Fix
Switch Node before starting the server:
```
nvm use 14        # for an Angular 9 project
npm run start:fast
```
On Windows nvm-windows: `nvm use 14.20.0` (or whichever 14.x is installed; list
with `nvm list`).

## Symptom recognition
- `No such module: http_parser` → Node too new for this Angular. Downgrade Node.
- Server exits with code 127 right after the npm banner → usually the same
  thing surfacing through the shell.

## Fast serve config
A "fast" build configuration has `aot:false` AND `optimization:false` (ideally
`buildOptimizer:false`, `vendorChunk:true` for cached rebuilds). `serve-doctor`
finds an existing one in `angular.json`; if none, it suggests a `start:fast`
script with the flags inline:

```
ng serve --port <N> --aot=false --optimization=false --source-map=false --vendor-chunk=true --progress=false
```

Note: `--build-optimizer` is a `ng build` flag, not valid on `ng serve` in
Angular 9 (it errors `Unknown option`). It's off automatically when
`--optimization=false`, so don't pass it to `serve`.
