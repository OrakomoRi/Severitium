'use strict';

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');
const { stripVTControlCharacters } = require('util');
const { execFile } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const SRC_DIR = path.join(ROOT, 'src');
const DIST_DIR = path.join(ROOT, 'dist');
const WEBP_DIR = path.join(SRC_DIR, 'assets', 'images', 'webp');
const IMAGE_MODULES_FILE = path.join(SRC_DIR, 'assets', 'preload', 'ImageModules.json');
const BUILD_JS_SCRIPT = path.join(ROOT, 'scripts', 'build-js', 'build-js.mjs');
const PAGES_WEBP_PREFIX = 'https://orakomori.github.io/Severitium/src/assets/images/webp/';

function parsePort() {
	const arg = process.argv.find(a => a.startsWith('--port='));
	if (arg) {
		const parsed = Number(arg.slice('--port='.length));
		if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) return parsed;
	}
	const envPort = Number(process.env.PORT);
	if (Number.isInteger(envPort) && envPort > 0 && envPort <= 65535) return envPort;
	return 4174;
}

const PORT = parsePort();

const CONTENT_TYPES = {
	'.js': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.map': 'application/json; charset=utf-8',
	'.webp': 'image/webp',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.svg': 'image/svg+xml',
};

const CHILD_BUILDERS = {
	vars: {
		label: 'variables',
		args: [path.join(ROOT, 'scripts', 'build-variables', 'build-variables.cjs')],
	},
	css: {
		label: 'CSS',
		args: [path.join(ROOT, 'scripts', 'build-css', 'build-css.cjs')],
	},
	icons: {
		label: 'icons',
		args: [path.join(ROOT, 'scripts', 'build-icons', 'build-icons.cjs')],
	},
};

const buildErrors = {};
const jsOutput = { loader: null, modules: null };
const jsGraphs = { loader: new Set(), modules: new Set() };
const jsHashes = { loader: null, modules: null };
const imgHashCache = new Map();
let cachedManifest = null;
let buildBundleWithGraph = null;

function cleanErrorText(raw) {
	const text = stripVTControlCharacters(String(raw || 'Build failed'));
	const lines = text
		.split(/\r?\n/)
		.map(l => l.trimEnd())
		.filter(l => l.trim() && !/Build failed in \d+ms/i.test(l));
	return (lines.length > 0 ? lines.slice(0, 8).join('\n') : text.trim()) || 'Build failed';
}

function hashBuffer(buf) {
	return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

function hashFile(filePath) {
	try {
		return hashBuffer(fs.readFileSync(filePath));
	} catch {
		return null;
	}
}

function writeAtomic(filePath, content) {
	fs.mkdirSync(path.dirname(filePath), { recursive: true });
	const tmpPath = `${filePath}.${process.pid}.tmp`;
	fs.writeFileSync(tmpPath, content, 'utf8');
	fs.renameSync(tmpPath, filePath);
}

function refreshManifest() {
	const errors = {};
	for (const [k, v] of Object.entries(buildErrors)) {
		if (v) errors[k] = v;
	}
	cachedManifest = {
		css: hashFile(path.join(DIST_DIR, 'style.release.min.css')),
		icons: hashFile(path.join(DIST_DIR, 'icons.release.min.css')),
		variables: hashFile(path.join(DIST_DIR, 'variables.json')),
		js: jsHashes.modules || hashFile(path.join(DIST_DIR, 'script.release.min.js')),
		loader: jsHashes.loader || hashFile(path.join(DIST_DIR, 'loader.min.js')),
		...(Object.keys(errors).length > 0 ? { errors } : {}),
	};
	return cachedManifest;
}

function runChildBuilder(key) {
	const builder = CHILD_BUILDERS[key];
	return new Promise((resolve) => {
		console.log(`[dev] Building ${builder.label}...`);
		execFile(process.execPath, builder.args, {
			cwd: ROOT,
			windowsHide: true,
			maxBuffer: 10 * 1024 * 1024,
		}, (error, stdout, stderr) => {
			if (stdout) process.stdout.write(stdout);
			if (stderr) process.stderr.write(stderr);
			if (error) {
				buildErrors[key] = cleanErrorText(stderr || error.message);
				console.error(`[dev] ${builder.label} build failed: ${error.message}`);
			} else {
				buildErrors[key] = null;
				console.log(`[dev] ${builder.label} ready`);
			}
			resolve();
		});
	});
}

async function runJsBuilder(entryIds) {
	const targets = entryIds && entryIds.length > 0 ? entryIds : ['loader', 'modules'];
	const errs = [];
	for (const entryId of targets) {
		const start = Date.now();
		try {
			const { code, moduleIds, fileName } = await buildBundleWithGraph(entryId, { devHmr: true, quiet: true });
			const buf = Buffer.from(code, 'utf8');
			jsOutput[entryId] = buf;
			jsGraphs[entryId] = moduleIds;
			jsHashes[entryId] = hashBuffer(buf);
			try {
				writeAtomic(path.join(DIST_DIR, fileName), code);
			} catch (writeErr) {
				console.warn(`[dev] Warning: failed to mirror ${fileName} to dist/: ${writeErr.message}`);
			}
			console.log(`[dev] JS (${entryId}) ready (${buf.byteLength} B) in ${Date.now() - start}ms`);
		} catch (error) {
			const msg = cleanErrorText(error?.stack || error?.message || String(error));
			errs.push(`[${entryId}] ${msg}`);
			console.error(`[dev] JS (${entryId}) build failed:\n${msg}`);
		}
	}
	buildErrors.js = errs.length > 0 ? errs.join('\n') : null;
}

function readManifest() {
	return cachedManifest || refreshManifest();
}

function sendBuffer(res, buf, contentType) {
	res.writeHead(200, {
		'Content-Type': contentType,
		'Content-Length': buf.byteLength,
		'Cache-Control': 'no-store',
		'Access-Control-Allow-Origin': '*',
	});
	res.end(buf);
}

function sendFile(res, filePath) {
	fs.readFile(filePath, (err, data) => {
		if (err) {
			res.writeHead(404, {
				'Content-Type': 'text/plain; charset=utf-8',
				'Cache-Control': 'no-store',
				'Access-Control-Allow-Origin': '*',
			});
			res.end('Not found');
			return;
		}
		const ext = path.extname(filePath).toLowerCase();
		sendBuffer(res, data, CONTENT_TYPES[ext] || 'application/octet-stream');
	});
}

function hashFileCached(fileAbs) {
	try {
		const stat = fs.statSync(fileAbs);
		if (!stat.isFile()) return null;
		const sig = `${stat.mtimeMs}:${stat.size}`;
		const cached = imgHashCache.get(fileAbs);
		if (cached && cached.sig === sig) return cached.hash;
		const hash = hashBuffer(fs.readFileSync(fileAbs));
		imgHashCache.set(fileAbs, { sig, hash });
		return hash;
	} catch {
		imgHashCache.delete(fileAbs);
		return null;
	}
}

function hashImageTarget(relPosixPath) {
	if (relPosixPath.includes('SEASON_PLACEHOLDER')) {
		const dirRel = path.posix.dirname(relPosixPath);
		const dirAbs = path.resolve(WEBP_DIR, dirRel);
		if (!dirAbs.startsWith(WEBP_DIR + path.sep) && dirAbs !== WEBP_DIR) return 'missing';
		try {
			const entries = fs.readdirSync(dirAbs)
				.filter(name => name.toLowerCase().endsWith('.webp'))
				.sort();
			const hasher = crypto.createHash('sha256');
			for (const name of entries) {
				const subHash = hashFileCached(path.join(dirAbs, name));
				if (subHash) {
					hasher.update(name);
					hasher.update(subHash);
				}
			}
			return hasher.digest('hex').slice(0, 12);
		} catch {
			return 'missing';
		}
	}

	const fileAbs = path.resolve(WEBP_DIR, relPosixPath);
	if (!fileAbs.startsWith(WEBP_DIR + path.sep)) return 'missing';
	return hashFileCached(fileAbs) || 'missing';
}

function buildDevImageManifest(req) {
	const raw = fs.readFileSync(IMAGE_MODULES_FILE, 'utf8');
	const list = JSON.parse(raw);
	const rawHost = typeof req.headers.host === 'string' ? req.headers.host : '';
	const host = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost) ? rawHost : `localhost:${PORT}`;
	const base = `http://${host}/__img/`;

	return list.map(item => {
		if (typeof item?.url !== 'string' || !item.url.startsWith(PAGES_WEBP_PREFIX)) {
			return item;
		}
		const relPosix = item.url.slice(PAGES_WEBP_PREFIX.length).replace(/^\/+/, '');
		const hash = hashImageTarget(relPosix);
		return {
			...item,
			url: `${base}${hash}/${relPosix}`,
		};
	});
}

function classifyChange(relativePath) {
	const normalized = relativePath.replace(/\\/g, '/').toLowerCase();
	if (normalized === 'modules/_variables/variables.css') return 'vars';
	if (normalized.endsWith('.css') && !normalized.endsWith('.min.css')) return 'css';
	if (normalized.startsWith('assets/images/svg/') && normalized.endsWith('.svg')) return 'icons';
	if ((normalized.endsWith('.js') || normalized.endsWith('.ts')) && !normalized.endsWith('.d.ts')) return 'js';
	return null;
}

const pending = new Set();
const pendingJsFiles = new Set();
let debounceTimer = null;
let building = false;

function resolveAffectedJsEntries(changedFiles) {
	if (changedFiles.size === 0 || (jsGraphs.loader.size === 0 && jsGraphs.modules.size === 0)) {
		return ['loader', 'modules'];
	}
	const affected = new Set();
	for (const filePosix of changedFiles) {
		const inLoader = jsGraphs.loader.has(filePosix);
		const inModules = jsGraphs.modules.has(filePosix);
		if (!inLoader && !inModules) {
			// New, deleted, or untracked file: rebuild both so globs pick it up
			return ['loader', 'modules'];
		}
		if (inLoader) affected.add('loader');
		if (inModules) affected.add('modules');
	}
	return [...affected];
}

async function drainQueue() {
	if (building || pending.size === 0) return;
	building = true;
	const tasks = [...pending];
	pending.clear();
	const changedJs = new Set(pendingJsFiles);
	pendingJsFiles.clear();

	for (const key of tasks) {
		if (key === 'js') {
			await runJsBuilder(resolveAffectedJsEntries(changedJs));
		} else {
			await runChildBuilder(key);
		}
		refreshManifest();
	}

	building = false;
	if (pending.size > 0) drainQueue();
}

function scheduleRebuild(key, absPosixPath) {
	pending.add(key);
	if (key === 'js' && absPosixPath) {
		pendingJsFiles.add(absPosixPath);
	}
	clearTimeout(debounceTimer);
	debounceTimer = setTimeout(() => {
		drainQueue();
	}, 150);
}

async function main() {
	const mod = await import(pathToFileURL(BUILD_JS_SCRIPT).href);
	buildBundleWithGraph = mod.buildBundleWithGraph;

	await runChildBuilder('vars');
	await runChildBuilder('css');
	await runChildBuilder('icons');
	await runJsBuilder(['loader', 'modules']);
	refreshManifest();

	const server = http.createServer((req, res) => {
		if (req.method === 'OPTIONS') {
			res.writeHead(204, {
				'Access-Control-Allow-Origin': '*',
				'Access-Control-Allow-Methods': 'GET, OPTIONS',
				'Access-Control-Allow-Headers': '*',
				'Cache-Control': 'no-store',
			});
			res.end();
			return;
		}

		const pathname = (req.url || '/').split('?')[0];

		if (pathname === '/__dev-manifest.json') {
			res.writeHead(200, {
				'Content-Type': 'application/json; charset=utf-8',
				'Cache-Control': 'no-store',
				'Access-Control-Allow-Origin': '*',
			});
			res.end(JSON.stringify(readManifest()));
			return;
		}

		if (pathname === '/loader.min.js' && jsOutput.loader) {
			sendBuffer(res, jsOutput.loader, CONTENT_TYPES['.js']);
			return;
		}

		if (pathname === '/script.release.min.js' && jsOutput.modules) {
			sendBuffer(res, jsOutput.modules, CONTENT_TYPES['.js']);
			return;
		}

		if (pathname === '/ImageModules.json') {
			try {
				const manifest = buildDevImageManifest(req);
				res.writeHead(200, {
					'Content-Type': 'application/json; charset=utf-8',
					'Cache-Control': 'no-store',
					'Access-Control-Allow-Origin': '*',
				});
				res.end(JSON.stringify(manifest));
			} catch (error) {
				res.writeHead(500, {
					'Content-Type': 'text/plain; charset=utf-8',
					'Cache-Control': 'no-store',
					'Access-Control-Allow-Origin': '*',
				});
				res.end(`Failed to build dev image manifest: ${error.message}`);
			}
			return;
		}

		if (pathname.startsWith('/__img/')) {
			const rest = pathname.slice('/__img/'.length);
			const slashIdx = rest.indexOf('/');
			if (slashIdx === -1) {
				res.writeHead(404, {
					'Content-Type': 'text/plain; charset=utf-8',
					'Cache-Control': 'no-store',
					'Access-Control-Allow-Origin': '*',
				});
				res.end('Not found');
				return;
			}
			const relImg = path.normalize(rest.slice(slashIdx + 1)).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
			const imgTarget = path.resolve(WEBP_DIR, relImg);
			if (!imgTarget.startsWith(WEBP_DIR + path.sep)) {
				res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
				res.end('Forbidden');
				return;
			}
			sendFile(res, imgTarget);
			return;
		}

		const safeRelative = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
		const target = path.resolve(DIST_DIR, safeRelative);
		if (!target.startsWith(DIST_DIR + path.sep)) {
			res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
			res.end('Forbidden');
			return;
		}

		sendFile(res, target);
	});

	server.on('error', (error) => {
		if (error.code === 'EADDRINUSE') {
			console.error(`[dev] Port ${PORT} is already in use. Stop the other server or pass --port=<N>.`);
		} else {
			console.error(`[dev] Server error: ${error.message}`);
		}
		process.exit(1);
	});

	const watcher = fs.watch(SRC_DIR, { recursive: true }, (_eventType, filename) => {
		if (!filename) return;
		const rel = String(filename);
		const key = classifyChange(rel);
		if (key) {
			const absPosix = path.resolve(SRC_DIR, rel).replace(/\\/g, '/');
			scheduleRebuild(key, absPosix);
		}
	});
	watcher.on('error', (error) => {
		console.error(`[dev] File watcher error: ${error.message}`);
	});

	server.listen(PORT, '127.0.0.1', () => {
		console.log(`[dev] Serving Severitium dist/ at http://localhost:${PORT}/`);
		console.log(`[dev] Manifest: http://localhost:${PORT}/__dev-manifest.json`);
		console.log('[dev] Watching src/ for CSS, variables, SVG icons, and JS/TS changes (in-memory Vite HMR)...');
	});

	function shutdown() {
		clearTimeout(debounceTimer);
		watcher.close();
		server.close(() => process.exit(0));
	}

	process.on('SIGINT', shutdown);
	process.on('SIGTERM', shutdown);
}

main().catch((error) => {
	console.error(`[dev] Fatal startup error: ${error?.stack || error}`);
	process.exit(1);
});
