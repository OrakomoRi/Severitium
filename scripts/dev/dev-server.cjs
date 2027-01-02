'use strict';

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFile, execFileSync } = require('child_process');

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

const BUILDERS = {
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
	js: {
		label: 'JS (vite)',
		args: [BUILD_JS_SCRIPT, '--dev-hmr'],
	},
};

const buildErrors = {};
let cachedManifest = null;

function refreshManifest() {
	const errors = {};
	for (const [k, v] of Object.entries(buildErrors)) {
		if (v) errors[k] = v;
	}
	cachedManifest = {
		css: hashFile(path.join(DIST_DIR, 'style.release.min.css')),
		icons: hashFile(path.join(DIST_DIR, 'icons.release.min.css')),
		variables: hashFile(path.join(DIST_DIR, 'variables.json')),
		js: hashFile(path.join(DIST_DIR, 'script.release.min.js')),
		loader: hashFile(path.join(DIST_DIR, 'loader.min.js')),
		...(Object.keys(errors).length > 0 ? { errors } : {}),
	};
	return cachedManifest;
}

function runBuilderSync(key) {
	const builder = BUILDERS[key];
	console.log(`[dev] Building ${builder.label}...`);
	execFileSync(process.execPath, builder.args, {
		cwd: ROOT,
		stdio: 'inherit',
		windowsHide: true,
	});
	buildErrors[key] = null;
}

function runBuilderAsync(key) {
	const builder = BUILDERS[key];
	return new Promise((resolve) => {
		console.log(`[dev] Rebuilding ${builder.label}...`);
		execFile(process.execPath, builder.args, {
			cwd: ROOT,
			windowsHide: true,
			maxBuffer: 10 * 1024 * 1024,
		}, (error, stdout, stderr) => {
			if (stdout) process.stdout.write(stdout);
			if (stderr) process.stderr.write(stderr);
			if (error) {
				const summary = (stderr || error.message || 'Build failed').trim();
				buildErrors[key] = summary;
				console.error(`[dev] ${builder.label} build failed: ${error.message}`);
			} else {
				buildErrors[key] = null;
				console.log(`[dev] ${builder.label} ready`);
			}
			resolve();
		});
	});
}

function hashFile(filePath) {
	try {
		const buf = fs.readFileSync(filePath);
		return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
	} catch {
		return null;
	}
}

function readManifest() {
	return cachedManifest || refreshManifest();
}

function sendFile(res, filePath) {
	if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
		res.writeHead(404, {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'no-store',
			'Access-Control-Allow-Origin': '*',
		});
		res.end('Not found');
		return;
	}

	const ext = path.extname(filePath).toLowerCase();
	res.writeHead(200, {
		'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream',
		'Cache-Control': 'no-store',
		'Access-Control-Allow-Origin': '*',
	});
	fs.createReadStream(filePath).pipe(res);
}

function hashImageTarget(relPosixPath) {
	const hasher = crypto.createHash('sha256');
	if (relPosixPath.includes('SEASON_PLACEHOLDER')) {
		const dirRel = path.posix.dirname(relPosixPath);
		const dirAbs = path.resolve(WEBP_DIR, dirRel);
		if (!dirAbs.startsWith(WEBP_DIR + path.sep) && dirAbs !== WEBP_DIR) return 'missing';
		try {
			const entries = fs.readdirSync(dirAbs)
				.filter(name => name.toLowerCase().endsWith('.webp'))
				.sort();
			for (const name of entries) {
				hasher.update(name);
				hasher.update(fs.readFileSync(path.join(dirAbs, name)));
			}
			return hasher.digest('hex').slice(0, 12);
		} catch {
			return 'missing';
		}
	}

	const fileAbs = path.resolve(WEBP_DIR, relPosixPath);
	if (!fileAbs.startsWith(WEBP_DIR + path.sep)) return 'missing';
	return hashFile(fileAbs) || 'missing';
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
let debounceTimer = null;
let building = false;

async function drainQueue() {
	if (building || pending.size === 0) return;
	building = true;
	const tasks = [...pending];
	pending.clear();

	for (const key of tasks) {
		await runBuilderAsync(key);
	}

	refreshManifest();
	building = false;
	if (pending.size > 0) drainQueue();
}

function scheduleRebuild(key) {
	pending.add(key);
	clearTimeout(debounceTimer);
	debounceTimer = setTimeout(() => {
		drainQueue();
	}, 150);
}

function main() {
	runBuilderSync('vars');
	runBuilderSync('css');
	runBuilderSync('icons');
	runBuilderSync('js');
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

	const watcher = fs.watch(SRC_DIR, { recursive: true }, (_eventType, filename) => {
		if (!filename) return;
		const key = classifyChange(String(filename));
		if (key) scheduleRebuild(key);
	});

	server.listen(PORT, '127.0.0.1', () => {
		console.log(`[dev] Serving Severitium dist/ at http://localhost:${PORT}/`);
		console.log(`[dev] Manifest: http://localhost:${PORT}/__dev-manifest.json`);
		console.log('[dev] Watching src/ for CSS, variables, SVG icons, and JS/TS changes...');
	});

	function shutdown() {
		clearTimeout(debounceTimer);
		watcher.close();
		server.close(() => process.exit(0));
	}

	process.on('SIGINT', shutdown);
	process.on('SIGTERM', shutdown);
}

main();
