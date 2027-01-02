import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { glob } from 'glob';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC_DIR = path.join(ROOT, 'src');
const DIST_DIR = path.join(ROOT, 'dist');

const WATCH = process.argv.includes('--watch');
const ENTRY_ARG = process.argv.find(a => a.startsWith('--entry='));
const ENTRY_FILTER = ENTRY_ARG ? ENTRY_ARG.slice('--entry='.length) : null;

const ENTRIES = [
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

function severitiumGlobImport() {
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
			const basePattern = rawPattern.startsWith('./')
				? path.join(SRC_DIR, rawPattern.slice(2))
				: rawPattern;
			const searchPattern = expandPatternForTs(basePattern);

			const matched = glob.sync(searchPattern, { windowsPathsNoEscape: true })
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

			console.log(`[build-js] ${rawPattern} -> ${matched.length} modules`);
			return matched.map(f => `import ${JSON.stringify(f)};`).join('\n');
		},
	};
}

function configFor(target) {
	return {
		configFile: false,
		root: ROOT,
		publicDir: false,
		envDir: false,
		logLevel: 'warn',
		plugins: [severitiumGlobImport()],
		build: {
			outDir: DIST_DIR,
			emptyOutDir: false,
			copyPublicDir: false,
			target: BROWSER_TARGETS,
			minify: 'terser',
			terserOptions: {
				safari10: false,
				format: { comments: false },
			},
			sourcemap: false,
			reportCompressedSize: false,
			lib: {
				entry: path.join(ROOT, target.entry),
				name: target.name,
				formats: ['iife'],
				fileName: () => target.fileName,
			},
			watch: WATCH ? {} : null,
		},
	};
}

async function main() {
	const selected = ENTRY_FILTER
		? ENTRIES.filter(e => e.id === ENTRY_FILTER)
		: ENTRIES;

	if (selected.length === 0) {
		throw new Error(`[build-js] Unknown --entry value: ${ENTRY_FILTER}`);
	}

	if (!WATCH) {
		for (const target of selected) {
			const outPath = path.join(DIST_DIR, target.fileName);
			if (fs.existsSync(outPath)) {
				fs.unlinkSync(outPath);
			}
		}
	}

	for (const target of selected) {
		const start = Date.now();
		await build(configFor(target));
		if (!WATCH) {
			const outPath = path.join(DIST_DIR, target.fileName);
			const size = fs.statSync(outPath).size;
			console.log(`[build-js] Built dist/${target.fileName} (${size} B) in ${Date.now() - start}ms`);
		}
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
