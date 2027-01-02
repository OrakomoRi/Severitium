import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { glob } from 'glob';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC_DIR = path.join(ROOT, 'src');
const DIST_DIR = path.join(ROOT, 'dist');

export const ENTRIES = [
	{
		id: 'loader',
		entry: 'src/loader.js',
		name: 'SeveritiumLoader',
		fileName: 'loader.min.js',
	},
	{
		id: 'modules',
		entry: 'src/modules.js',
		name: 'SeveritiumModules',
		fileName: 'script.release.min.js',
	},
];

const BROWSER_TARGETS = ['chrome125', 'edge125', 'safari17.2', 'firefox121'];
const GLOB_PREFIX = '\0severitium-glob:';

function toPosix(filePath) {
	return path.resolve(filePath).replace(/\\/g, '/');
}

function stripExt(filePath) {
	return filePath.replace(/\.(js|ts)$/, '');
}

function isIncludedModule(filePath) {
	if (!filePath.endsWith('.js') && !filePath.endsWith('.ts')) return false;
	if (filePath.endsWith('.d.ts')) return false;
	if (/\.(test|spec)\.(js|ts)$/.test(filePath)) return false;
	return true;
}

function expandPatternForTs(pattern) {
	return pattern.endsWith('.js') ? `${pattern.slice(0, -3)}.{js,ts}` : pattern;
}

function severitiumGlobImport({ quiet = false } = {}) {
	return {
		name: 'severitium-glob-import',
		enforce: 'pre',
		resolveId(id) {
			if (id.includes('*')) {
				return GLOB_PREFIX + id;
			}
			return null;
		},
		load(id) {
			if (!id.startsWith(GLOB_PREFIX)) return null;

			const rawPattern = id.slice(GLOB_PREFIX.length);
			const relPattern = rawPattern.startsWith('./') ? rawPattern.slice(2) : rawPattern;
			const searchPattern = expandPatternForTs(relPattern);

			const matched = glob.sync(searchPattern, {
				cwd: SRC_DIR,
				absolute: true,
				windowsPathsNoEscape: true,
			})
				.filter(isIncludedModule)
				.map(toPosix);

			if (matched.length === 0) {
				throw new Error(`[build-js] Glob pattern matched 0 files: ${rawPattern}`);
			}

			const seenStems = new Map();
			for (const file of matched) {
				const stem = stripExt(file);
				if (seenStems.has(stem)) {
					throw new Error(
						`[build-js] Duplicate module stem detected: ${seenStems.get(stem)} and ${file}`
					);
				}
				seenStems.set(stem, file);
			}

			matched.sort((a, b) => {
				const ka = stripExt(a);
				const kb = stripExt(b);
				return ka < kb ? -1 : ka > kb ? 1 : 0;
			});

			if (!quiet) {
				console.log(`[build-js] ${rawPattern} -> ${matched.length} modules`);
			}
			return matched.map(f => `import ${JSON.stringify(f)};`).join('\n');
		},
	};
}

function configFor(target, { watch = false, devHmr = false, write = true, quiet = false } = {}) {
	return {
		configFile: false,
		root: ROOT,
		publicDir: false,
		envDir: false,
		logLevel: quiet ? 'silent' : 'warn',
		define: {
			__SEVERITIUM_DEV_HMR__: JSON.stringify(Boolean(devHmr)),
		},
		plugins: [severitiumGlobImport({ quiet })],
		build: {
			outDir: DIST_DIR,
			emptyOutDir: false,
			copyPublicDir: false,
			write,
			target: BROWSER_TARGETS,
			minify: 'terser',
			terserOptions: {
				safari10: false,
				format: { comments: false },
			},
			rolldownOptions: {
				output: {
					strict: true,
				},
			},
			sourcemap: false,
			reportCompressedSize: false,
			lib: {
				entry: path.join(ROOT, target.entry),
				name: target.name,
				formats: ['iife'],
				fileName: () => target.fileName,
			},
			watch: watch ? {} : null,
		},
	};
}

/**
 * Build one entry in memory (no disk writes) and return both the bundle code and its
 * resolved source module IDs (normalized POSIX paths).
 *
 * @param {'loader'|'modules'} entryId
 * @param {{ devHmr?: boolean, quiet?: boolean }} [options]
 * @returns {Promise<{ code: string, moduleIds: Set<string>, fileName: string }>}
 */
export async function buildBundleWithGraph(entryId, { devHmr = false, quiet = true } = {}) {
	const target = ENTRIES.find(e => e.id === entryId);
	if (!target) {
		throw new Error(`[build-js] Unknown entry id: ${entryId}`);
	}
	const output = await build(configFor(target, { devHmr, write: false, quiet }));
	const list = Array.isArray(output) ? output : [output];
	for (const bundle of list) {
		if (!bundle?.output) continue;
		const chunk = bundle.output.find(item => item.type === 'chunk');
		if (chunk) {
			const moduleIds = new Set();
			for (const modId of Object.keys(chunk.modules || {})) {
				if (modId && !modId.startsWith('\0')) {
					moduleIds.add(toPosix(modId));
				}
			}
			return { code: chunk.code, moduleIds, fileName: target.fileName };
		}
	}
	throw new Error(`[build-js] No chunk emitted for ${entryId}`);
}

/**
 * Build one entry in memory (no disk writes), used by contract tests.
 *
 * @param {'loader'|'modules'} entryId
 * @param {{ devHmr?: boolean }} [options]
 * @returns {Promise<string>}
 */
export async function buildBundleInMemory(entryId, { devHmr = false } = {}) {
	const { code } = await buildBundleWithGraph(entryId, { devHmr, quiet: true });
	return code;
}

function writeAtomic(filePath, content) {
	fs.mkdirSync(path.dirname(filePath), { recursive: true });
	const tmpPath = `${filePath}.${process.pid}.tmp`;
	fs.writeFileSync(tmpPath, content, 'utf8');
	fs.renameSync(tmpPath, filePath);
}

async function runCli() {
	const watch = process.argv.includes('--watch');
	const devHmr = process.argv.includes('--dev-hmr');
	const entryArg = process.argv.find(a => a.startsWith('--entry='));
	const entryFilter = entryArg ? entryArg.slice('--entry='.length) : null;

	const selected = entryFilter
		? ENTRIES.filter(e => e.id === entryFilter)
		: ENTRIES;

	if (selected.length === 0) {
		throw new Error(`[build-js] Unknown --entry value: ${entryFilter}`);
	}

	if (watch) {
		for (const target of selected) {
			await build(configFor(target, { watch: true, devHmr, write: true }));
		}
		return;
	}

	for (const target of selected) {
		const start = Date.now();
		const { code } = await buildBundleWithGraph(target.id, { devHmr, quiet: false });
		const outPath = path.join(DIST_DIR, target.fileName);
		writeAtomic(outPath, code);
		const size = Buffer.byteLength(code, 'utf8');
		console.log(`[build-js] Built dist/${target.fileName} (${size} B) in ${Date.now() - start}ms`);
	}
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
	runCli().catch((error) => {
		console.error(error);
		process.exit(1);
	});
}
