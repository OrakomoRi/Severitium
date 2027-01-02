# Build and Utility Scripts

All repository build, dev-server, hook, and maintenance scripts live under `scripts/`.

| Script | npm command | Purpose | Outputs |
|---|---|---|---|
| `scripts/build-js/build-js.mjs` | `npm run build` | Bundles `src/loader.js` and `src/modules.js` into strict classic IIFE bundles with Vite 8 + Terser, deterministic extensionless POSIX glob ordering, atomic writes, and optional `--dev-hmr` / `--watch`. | `dist/loader.min.js`, `dist/script.release.min.js` |
| `scripts/build-css/build-css.cjs` | `npm run build:css` | Collects `src/libs`, `src/core`, `src/utils`, and `src/modules` CSS (excluding `_variables`, with `General/` first and `_easter-eggs/` last), runs Autoprefixer against the supported browser matrix, and minifies via `csso`. | `dist/style.release.css`, `dist/style.release.min.css` |
| `scripts/build-variables/build-variables.cjs` | `npm run build:vars` | Copies and minifies `src/modules/_variables/variables.css` and parses `:root` custom properties into JSON. Exits non-zero if `variables.css` is missing. | `dist/variables.css`, `dist/variables.min.css`, `dist/variables.json` |
| `scripts/build-icons/build-icons.cjs` | `npm run build:icons` | Encodes all SVGs under `src/assets/images/svg/` into `--severitium-*-icon` CSS custom properties, sorted deterministically, and fails on duplicate names. | `dist/icons.release.css`, `dist/icons.release.min.css` |
| `scripts/dev/dev-server.cjs` | `npm run dev` | Runs an initial full build (`--dev-hmr` in-memory Vite for JS), serves `dist/`, rewritten `/ImageModules.json` (`/__img/<hash>/...`), and `/__dev-manifest.json` at `http://localhost:4174/`, and watches `src/` for incremental CSS/JS/TS/icon rebuilds. | Live HTTP server on `127.0.0.1:4174` |
| `scripts/image-manifest/generate-image-manifest.cjs` | `npm run manifest` | Scans `images/` for before/after screenshot pairs across categories and generates the site gallery manifest. | `site/config/image-manifest.json` |
| `scripts/update-scripts-version/inject-version.cjs` | `.githooks/pre-commit` | Reads the staged `package.json` version and syncs `CLIENT_VERSION` in `release/severitium.client.js` and `@version` in `release/severitium.user.js`. | Updates and stages `release/severitium.{client,user}.js` |
| `scripts/changelog/generate-changelog.cjs` | `npm run changelog` | Optional legacy helper that summarizes module changes between SemVer tags (plain tags like `1.10.0`, without a `v` prefix). | Stdout / changelog snippet |

## Full Build and Verification

- `npm run build:all` — runs Vite (`dist/loader.min.js`, `dist/script.release.min.js`) plus `build:css`, `build:vars`, and `build:icons`.
- `npm run typecheck` — runs TypeScript (`tsc --noEmit`).
- `npm test` — runs the headless Chromium contract test suite (`node tests/run.js contracts`).
- `OUTPUT_DIR` overrides the destination directory (`dist/` by default) for the CSS, variables, and icons builders.
