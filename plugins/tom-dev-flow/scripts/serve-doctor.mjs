#!/usr/bin/env node
// serve-doctor — inspect an Angular project's dev-serve story for tom-dev-flow.
//
// Reports: framework major, the Node major that framework needs, whether the
// CURRENT node satisfies it, an existing fast serve config (aot/optimization
// off) if present in angular.json, the current `start` script, and a suggested
// `start:fast` script string (NOT written — the skill asks before editing).
//
// Output: JSON to stdout. Read-only; never edits files.
//
// Usage:
//   node serve-doctor.mjs --in <absolute-path-to-project-root> [--port 4200]

import fs from 'node:fs';
import path from 'node:path';

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const ROOT = path.resolve(arg('--in', '.'));
const PORT = arg('--port', null);
const warnings = [];

function readJson(p) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')); }
  catch { return null; }
}

const pkg = readJson('package.json');
if (!pkg) {
  console.error(JSON.stringify({ error: `No package.json at ${ROOT}` }));
  process.exit(1);
}
const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
const scripts = pkg.scripts || {};

// ─── Framework + required Node major ───────────────────────────────────────
// Angular CLI dev-server pulls in websocket-driver, which calls
// process.binding('http_parser') — removed in modern Node. Angular 9 dies on
// Node >= ~17 with "No such module: http_parser". Map framework major -> a Node
// major known to work for `ng serve`.
const angularRaw = deps['@angular/core'] || deps['@angular/cli'] || null;
let framework = null;
let frameworkMajor = null;
let requiredNodeMajor = null;

if (angularRaw) {
  framework = 'angular';
  frameworkMajor = parseInt(String(angularRaw).replace(/^[~^>=<\s]+/, ''), 10);
  // Conservative, battle-tested mapping for `ng serve` dev runtime.
  const ng2node = {
    8: 12, 9: 14, 10: 14, 11: 14, 12: 14,
    13: 16, 14: 16, 15: 18, 16: 18, 17: 18, 18: 20, 19: 20
  };
  requiredNodeMajor = ng2node[frameworkMajor] || (frameworkMajor >= 18 ? 20 : 16);
}

const currentNodeMajor = parseInt(process.versions.node.split('.')[0], 10);
let nodeOk = true;
if (requiredNodeMajor != null) {
  // Same major is ideal; allow current >= required only up to the next LTS gap.
  nodeOk = currentNodeMajor === requiredNodeMajor
    || (currentNodeMajor > requiredNodeMajor && currentNodeMajor <= requiredNodeMajor + 2);
  if (!nodeOk) {
    warnings.push(
      `Current Node v${process.versions.node} likely incompatible with ${framework} ${frameworkMajor} dev-server. ` +
      `Use Node ${requiredNodeMajor} (e.g. \`nvm use ${requiredNodeMajor}\`). ` +
      (currentNodeMajor >= 17 && frameworkMajor <= 12
        ? 'Symptom on too-new Node: "An unhandled exception occurred: No such module: http_parser".'
        : '')
    );
  }
}

// ─── angular.json: existing fast serve config ──────────────────────────────
// A "fast" build configuration has aot:false AND optimization:false (and ideally
// buildOptimizer:false). ng serve maps to a build target's configuration.
const angularJson = readJson('angular.json');
let fastConfig = null;
let buildConfigs = [];
let defaultProject = null;
if (angularJson && angularJson.projects) {
  defaultProject = angularJson.defaultProject || Object.keys(angularJson.projects)[0];
  const proj = angularJson.projects[defaultProject];
  const build = proj && proj.architect && (proj.architect.build || proj.architect.browser);
  const configs = (build && build.configurations) || {};
  buildConfigs = Object.keys(configs);
  for (const name of buildConfigs) {
    const c = configs[name] || {};
    const aotOff = c.aot === false;
    const optOff = c.optimization === false;
    if (aotOff && optOff) { fastConfig = name; break; }
  }
}

// ─── Suggested start:fast script ───────────────────────────────────────────
// Reuse the existing `start`/`serve` invocation shape (memory flags, ng path)
// when possible; otherwise build a sane default. Append the dev-fast flags.
const existingStart = scripts['start:fast'] || null;
const baseStart = scripts.start || scripts.serve || null;
const port = PORT || (baseStart && (baseStart.match(/--port\s+(\d+)/) || [])[1]) || '4200';

const ngInvoke = baseStart && /node\b/.test(baseStart)
  ? (baseStart.match(/^(node[^]*?ng\b)/) || [])[1] || 'node --max_old_space_size=8048 ./node_modules/@angular/cli/bin/ng'
  : 'ng';

let suggestedStartFast = null;
if (framework === 'angular' && !existingStart) {
  if (fastConfig) {
    suggestedStartFast = `${ngInvoke} serve --configuration=${fastConfig} --port ${port}`.replace(/\s+serve\s+serve/, ' serve');
  } else {
    suggestedStartFast = `${ngInvoke} serve --port ${port} --aot=false --optimization=false --source-map=false --vendor-chunk=true --progress=false`;
  }
  // normalize: ngInvoke may already contain 'ng' but not 'serve'
  if (!/serve/.test(suggestedStartFast)) {
    suggestedStartFast = suggestedStartFast.replace(/(ng(?:\.js)?)(\s|$)/, '$1 serve$2');
  }
}

const out = {
  projectRoot: ROOT,
  framework,
  frameworkMajor,
  currentNode: process.versions.node,
  currentNodeMajor,
  requiredNodeMajor,
  nodeOk,
  defaultProject,
  buildConfigs,
  fastConfig,                 // existing fast config name, or null
  existingStartFast: existingStart,
  baseStartScript: baseStart,
  suggestedStartFast,         // null if start:fast already exists
  warnings
};

console.log(JSON.stringify(out, null, 2));
