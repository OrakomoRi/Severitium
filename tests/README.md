# Severitium Test & Benchmark Suite

Zero-dependency real-browser verification and benchmarking suite for core runtime modules (`MutationHandler`, `InlineStyleRemover`, `StyleRuleInterceptor`, `StyleRuleInspector`).

All checks run against isolated synthetic DOM and CSSOM fixtures in real Chromium instances over Chrome DevTools Protocol (CDP), completely decoupled from specific game screens or selector names.

## Requirements

- **Node.js 22.12+** (uses native `node:test`, `node:assert/strict`, `node:module` `stripTypeScriptTypes`, and global `WebSocket`; run `npm ci` first so Vite is available for bundle/hot-reload contracts)
- Any locally installed Chromium-based browser (Chrome, Chromium, Edge, or Brave)
- Run `npm run build` before `npm test` so `dist/` bundles exist for `bundle-smoke.test.js`

## Architecture

### Layer 1 — Behavioral Contracts & Resource Invariants (`tests/contracts/`)

Fast isolated `BrowserContext` tests executed via `node --test`:

- `stats.test.js` — pure unit tests for quantile summaries, Welch's t-test, and Mann-Whitney U comparisons.
- `mutation-handler.test.js` — `onMutation`, `watchElement` appearance/nested matching/class coalescing/`attributeFilter: []`/non-class attributes/node reuse, failure isolation (a throwing handler or callback is reported and the batch continues), plus `O(1)` observer count bounds, disconnect cleanup by registration (re-classed, ancestor-dependent and moved elements), and `WeakRef` + forced GC leak checks.
- `inline-style-remover.test.js` — `singleClearAllInlineStyle`, `continuousClearInlineStyle`, `continuousClearAllInlineStyle`, observer cleanup, and GC checks.
- `style-rule-interceptor.test.js` — pre-existing rule scanning, dynamic `CSSStyleSheet.insertRule` interception, duplicate suppression, `properties`/`scope` filtering, `destroy()`, the host contract under a throwing subscriber (return value, native exceptions, `length`), `deleteRule` eviction, `values` priority across rules, interaction-only/pseudo-element rules ignored, and `bindInsert`.
- `style-rule-inspector.test.js` — `elementHasStyleRule` (`like`/`exact`/case sensitivity) and `findElementsByStyleRule` uniqueness/scope rules.
- `bundle-smoke.test.js` — built `dist/loader.min.js` + `dist/script.release.min.js` strict-mode and Chromium boot smoke contract.
- `hot-reload.test.js` — Live JS hot-reload (`DevRuntime` 5-swap leak/listener/observer invariance, throw/falsy/syntax rollback, timer/rAF disposal, production dead-code elimination, and unshadowed API guard).

### Layer 2 — Synthetic Performance & Memory Benchmarks (`tests/benchmarks/`)

Interleaved round-robin Chromium benchmarks comparing uninstrumented timed iterations (`probe: false`) alongside one instrumented structural probe (`probe: true`) per revision:

- `mount-burst` — inserting 1,000 6-node cards under 12 active watchers.
- `background-churn` — 2,000 unrelated `class` mutations and 500 leaf add/remove cycles with inactive watchers.
- `node-reuse` — mutating watched inner badge classes across 400 pre-mounted cards with redundant same-frame flips.
- `style-attr-churn` — mounting, re-styling, and unmounting 200 inline-styled elements followed by unrelated DOM churn.
- `style-rules` — tracking 300 dynamically inserted CSS rules across 5 rule watchers and inspecting 500 elements.
- `memory-retention` — 20 mount/unmount cycles of 250 cards (10,000 tracked `WeakRef`s) with forced V8/Oilpan GC verification.

Each scenario reports median, IQR, p95 frame duration, CDP `ScriptDuration` / `RecalcStyleDuration` + `LayoutDuration`, structural observer/query counters, and two-tailed Mann-Whitney U + Welch's t-test verdicts (`faster`, `slower`, or `same`).

## Quick Commands

```bash
# Run Layer 1 contract tests on current working tree
npm test

# Run contract tests against a historical git ref (no extra checkout needed)
npm test -- --ref=HEAD~1

# Run benchmark suite on current working tree
npm run test:bench

# Run interleaved A/B benchmark comparing previous commit vs working tree
npm run test:compare

# Custom milestone A/B comparison with filtered scenario and JSON report
npm run test:bench -- --refs=HEAD~1,worktree --scenario=mount-burst,background-churn --samples=9 --warmup=2 --out=bench-report.json
```

If an older revision predates a tested module or export, incompatible tests and benchmark scenarios are skipped automatically with a clear reason.

## Adding Tests or Benchmarks

- **New contract test:** create `tests/contracts/<name>.test.js`, initialize `setupSuite()`, guard optional modules with `suite.requireModule(t, 'src/...')`, and execute assertions inside `suite.withSandbox(...)`.
- **New benchmark scenario:** add a module in `tests/benchmarks/scenarios/` exporting `{ id, title, description, requiredModules, runProbe, runSample }` and register it in `tests/benchmarks/scenarios/index.js`.

## Environment Variables

| Variable | Purpose | Default |
|---|---|---|
| `SEVERITIUM_TEST_REF` | Default git ref or `worktree` for contract tests | `worktree` |
| `SEVERITIUM_TEST_REFS` | Comma-separated refs for benchmarks | `worktree` |
| `SEVERITIUM_TEST_BROWSER` / `CHROME_PATH` | Explicit browser binary path | Auto-detected |
| `SEVERITIUM_TEST_TMPDIR` | Base directory for temporary browser profiles | `os.tmpdir()` |
| `SEVERITIUM_TEST_FILTER` | Substring filter passed to `--test-name-pattern` | None |
| `SEVERITIUM_BENCH_SAMPLES` | Measured iterations per benchmark scenario | `9` |
| `SEVERITIUM_BENCH_WARMUP` | Warmup iterations per benchmark scenario | `2` |
| `SEVERITIUM_BENCH_SCENARIO` | Comma-separated benchmark scenario IDs | All |
| `SEVERITIUM_TEST_TIMEOUT` | Per-command timeout in milliseconds | `30000` |
