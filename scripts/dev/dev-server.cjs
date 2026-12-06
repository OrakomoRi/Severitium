'use strict';

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFile, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const SRC_DIR = path.join(ROOT, 'src');
const DIST_DIR = path.join(ROOT, 'dist');
const IMAGE_MODULES_FILE = path.join(SRC_DIR, 'assets', 'preload', 'ImageModules.json');
const ROLLUP_BIN = require.resolve('rollup/dist/bin/rollup', { paths: [ROOT] });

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
		label: 'JS (rollup)',
		args: [ROLLUP_BIN, '-c'],
	},
};

function runBuilderSync(key) {
	const builder = BUILDERS[key];
	console.log(`[dev] Building ${builder.label}...`);
	execFileSync(process.execPath, builder.args, {
		cwd: ROOT,
		stdio: 'inherit',
		windowsHide: true,
	});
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
				console.error(`[dev] ${builder.label} build failed: ${error.message}`);
			} else {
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
	return {
		css: hashFile(path.join(DIST_DIR, 'style.release.min.css')),
		icons: hashFile(path.join(DIST_DIR, 'icons.release.min.css')),
		variables: hashFile(path.join(DIST_DIR, 'variables.json')),
		js: hashFile(path.join(DIST_DIR, 'script.release.min.js')),
		loader: hashFile(path.join(DIST_DIR, 'loader.min.js')),
	};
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

function classifyChange(relativePath) {
	const normalized = relativePath.replace(/\\/g, '/').toLowerCase();
	if (normalized === 'modules/_variables/variables.css') return 'vars';
	if (normalized.endsWith('.css') && !normalized.endsWith('.min.css')) return 'css';
	if (normalized.startsWith('assets/images/svg/') && normalized.endsWith('.svg')) return 'icons';
	if (normalized.endsWith('.js')) return 'js';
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
			sendFile(res, IMAGE_MODULES_FILE);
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
		console.log('[dev] Watching src/ for CSS, variables, SVG icons, and JS changes...');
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
