import fs from 'node:fs';
import http from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT } from './config.js';
import { createSourceProvider } from './source-provider.js';

const RUNTIME_DIR = path.resolve(fileURLToPath(new URL('./runtime', import.meta.url)));

const CONTENT_TYPES = {
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.ts': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.html': 'text/html; charset=utf-8',
};

const SANDBOX_HTML = `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<title>Sandbox</title>
</head>
<body></body>
</html>
`;

function sendResponse(res, status, contentType, body) {
	res.writeHead(status, {
		'Content-Type': contentType,
		'Cache-Control': 'no-store',
		'Access-Control-Allow-Origin': '*',
	});
	res.end(body);
}

/**
 * Start a local ephemeral HTTP server serving isolated HTML sandboxes, test runtime
 * helpers, and ES modules resolved either from the working tree or from any git ref.
 *
 * @param {object} [options]
 * @param {string} [options.repoRoot]
 */
export async function startModuleServer({ repoRoot = REPO_ROOT } = {}) {
	const sourceProvider = createSourceProvider(repoRoot);

	const server = http.createServer((req, res) => {
		const urlPath = (req.url || '/').split('?')[0];

		if (urlPath === '/sandbox' || urlPath.startsWith('/sandbox/')) {
			sendResponse(res, 200, CONTENT_TYPES['.html'], SANDBOX_HTML);
			return;
		}

		if (urlPath.startsWith('/__runtime/')) {
			const relName = urlPath.slice('/__runtime/'.length);
			if (!relName || relName.includes('/') || relName.includes('\\') || relName.includes('..')) {
				sendResponse(res, 403, 'text/plain; charset=utf-8', 'Forbidden');
				return;
			}
			const filePath = path.resolve(RUNTIME_DIR, relName);
			if (!filePath.startsWith(RUNTIME_DIR + path.sep) || !fs.existsSync(filePath)) {
				sendResponse(res, 404, 'text/plain; charset=utf-8', 'Not found');
				return;
			}
			const ext = path.extname(filePath).toLowerCase();
			sendResponse(res, 200, CONTENT_TYPES[ext] || 'application/octet-stream', fs.readFileSync(filePath));
			return;
		}

		if (urlPath.startsWith('/ref/')) {
			const rest = urlPath.slice('/ref/'.length);
			const slashIndex = rest.indexOf('/');
			if (slashIndex === -1) {
				sendResponse(res, 404, 'text/plain; charset=utf-8', 'Not found');
				return;
			}

			let ref;
			let relPath;
			try {
				ref = decodeURIComponent(rest.slice(0, slashIndex));
				relPath = decodeURIComponent(rest.slice(slashIndex + 1));
			} catch {
				sendResponse(res, 400, 'text/plain; charset=utf-8', 'Malformed path');
				return;
			}

			try {
				const resolved = sourceProvider.resolveSourcePath(ref, relPath);
				if (!resolved) {
					sendResponse(res, 404, 'text/plain; charset=utf-8', 'Not found');
					return;
				}
				let body = sourceProvider.readFile(ref, relPath);
				if (resolved.isTypeScript) {
					body = stripTypeScriptTypes(body.toString('utf8'), {
						mode: 'strip',
						sourceUrl: resolved.path,
					});
					sendResponse(res, 200, CONTENT_TYPES['.js'], body);
					return;
				}
				const ext = path.extname(relPath).toLowerCase();
				sendResponse(res, 200, CONTENT_TYPES[ext] || 'application/octet-stream', body);
			} catch {
				sendResponse(res, 403, 'text/plain; charset=utf-8', 'Forbidden');
			}
			return;
		}

		sendResponse(res, 404, 'text/plain; charset=utf-8', 'Not found');
	});

	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(0, '127.0.0.1', resolve);
	});

	const address = server.address();
	const origin = `http://127.0.0.1:${address.port}`;

	function sandboxUrl(ref = 'worktree') {
		const normalized = sourceProvider.normalizeRef(ref);
		return `${origin}/sandbox/${encodeURIComponent(normalized)}`;
	}

	function moduleUrl(ref, relPath) {
		const normalized = sourceProvider.normalizeRef(ref);
		const posixPath = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
		const encodedSegments = posixPath.split('/').map(seg => encodeURIComponent(seg)).join('/');
		return `${origin}/ref/${encodeURIComponent(normalized)}/${encodedSegments}`;
	}

	function runtimeUrl(name) {
		return `${origin}/__runtime/${encodeURIComponent(name)}`;
	}

	function hasModule(ref, relPath) {
		return sourceProvider.hasFile(ref, relPath);
	}

	function close() {
		return new Promise(resolve => {
			server.close(() => resolve());
		});
	}

	return {
		origin,
		sandboxUrl,
		moduleUrl,
		runtimeUrl,
		hasModule,
		sourceProvider,
		close,
	};
}
