import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { findBrowserExecutable } from './browser-finder.js';
import { CdpConnection } from './cdp.js';
import { PROBE_BOOTSTRAP_SOURCE } from './runtime/probe-bootstrap.js';

function delay(ms) {
	return new Promise(resolve => setTimeout(resolve, ms));
}

async function removeDirWithRetries(dirPath, attempts = 8) {
	for (let i = 0; i < attempts; i += 1) {
		try {
			fs.rmSync(dirPath, { recursive: true, force: true });
			return;
		} catch {
			if (i < attempts - 1) await delay(80);
		}
	}
}

async function waitForWsEndpoint(child, profileDir, timeoutMs) {
	return new Promise((resolve, reject) => {
		let settled = false;
		const rl = readline.createInterface({ input: child.stderr });
		const stderrLines = [];

		function finish(err, wsUrl) {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			clearInterval(activePortPoll);
			rl.close();
			child.removeListener('exit', onExit);
			child.removeListener('error', onError);
			if (err) reject(err);
			else resolve(wsUrl);
		}

		function onExit(code) {
			const tail = stderrLines.slice(-8).join('\n');
			finish(new Error(`Browser exited early with code ${code}${tail ? `:\n${tail}` : ''}`));
		}

		function onError(err) {
			finish(err);
		}

		const timer = setTimeout(() => {
			finish(new Error(`Timed out waiting for headless browser DevTools endpoint after ${timeoutMs}ms`));
		}, timeoutMs);

		const activePortPoll = setInterval(() => {
			const portFile = path.join(profileDir, 'DevToolsActivePort');
			try {
				if (!fs.existsSync(portFile)) return;
				const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
				if (lines.length >= 2 && /^\d+$/.test(lines[0]) && lines[1].startsWith('/')) {
					finish(null, `ws://127.0.0.1:${lines[0]}${lines[1]}`);
				}
			} catch {
				// file may still be written
			}
		}, 100);

		rl.on('line', line => {
			stderrLines.push(line);
			const match = line.match(/DevTools listening on (ws:\/\/\S+)/);
			if (match) finish(null, match[1]);
		});

		child.once('exit', onExit);
		child.once('error', onError);
	});
}

function formatRemoteException(details) {
	if (!details) return 'Unknown page exception';
	if (details.exception?.description) return details.exception.description;
	if (details.exception?.value !== undefined) return String(details.exception.value);
	return details.text || 'Page runtime exception';
}

/**
 * Launch an isolated headless Chromium instance managed over CDP.
 *
 * @param {object} [options]
 * @param {string | null} [options.executablePath]
 * @param {string} [options.tmpDir]
 * @param {number} [options.timeoutMs=20000]
 */
export async function launchBrowser({
	executablePath = null,
	tmpDir = os.tmpdir(),
	timeoutMs = 20000,
} = {}) {
	const browserBin = findBrowserExecutable(executablePath);
	const resolvedTmpDir = path.resolve(tmpDir);
	fs.mkdirSync(resolvedTmpDir, { recursive: true });
	const profileDir = fs.mkdtempSync(path.join(resolvedTmpDir, 'sv-chromium-'));

	const args = [
		'--headless=new',
		'--remote-debugging-port=0',
		`--user-data-dir=${profileDir}`,
		'--no-first-run',
		'--no-default-browser-check',
		'--disable-extensions',
		'--disable-sync',
		'--disable-component-update',
		'--disable-background-networking',
		'--disable-background-timer-throttling',
		'--disable-backgrounding-occluded-windows',
		'--disable-renderer-backgrounding',
		'--metrics-recording-only',
		'--mute-audio',
		'--window-size=1280,800',
		'about:blank',
	];
	if (process.platform === 'linux' && (process.env.CI === 'true' || process.env.SEVERITIUM_TEST_NO_SANDBOX === '1')) {
		args.splice(1, 0, '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage');
	}

	const child = spawn(browserBin, args, {
		stdio: ['ignore', 'ignore', 'pipe'],
		windowsHide: true,
	});

	let closed = false;
	const cdp = new CdpConnection();

	function emergencyKill() {
		if (closed) return;
		closed = true;
		try {
			cdp.close();
		} catch {
			// ignore
		}
		if (!child.killed) {
			try {
				child.kill();
			} catch {
				// ignore
			}
		}
	}

	const onSigint = () => {
		emergencyKill();
		process.exit(130);
	};
	const onSigterm = () => {
		emergencyKill();
		process.exit(143);
	};
	process.on('exit', emergencyKill);
	process.on('SIGINT', onSigint);
	process.on('SIGTERM', onSigterm);

	try {
		const wsUrl = await waitForWsEndpoint(child, profileDir, timeoutMs);
		await cdp.connect(wsUrl, timeoutMs);
	} catch (err) {
		emergencyKill();
		process.off('exit', emergencyKill);
		process.off('SIGINT', onSigint);
		process.off('SIGTERM', onSigterm);
		await removeDirWithRetries(profileDir);
		throw err;
	}

	async function getVersion() {
		return cdp.send('Browser.getVersion');
	}

	async function newSandbox({ url, probe = false } = {}) {
		const { browserContextId } = await cdp.send('Target.createBrowserContext', {
			disposeOnDetach: true,
		});

		let targetId = null;
		let sessionId = null;
		let sandboxClosed = false;
		const errors = [];
		let unbindException = () => {};

		try {
			const created = await cdp.send('Target.createTarget', {
				url: 'about:blank',
				browserContextId,
			});
			targetId = created.targetId;

			const attached = await cdp.send('Target.attachToTarget', {
				targetId,
				flatten: true,
			});
			sessionId = attached.sessionId;
			const page = cdp.session(sessionId);

			await page.send('Page.enable');
			await page.send('Runtime.enable');
			await page.send('Performance.enable');
			await page.send('HeapProfiler.enable');

			unbindException = page.on('Runtime.exceptionThrown', params => {
				errors.push(formatRemoteException(params.exceptionDetails));
			});

			if (probe) {
				await page.send('Page.addScriptToEvaluateOnNewDocument', {
					source: PROBE_BOOTSTRAP_SOURCE,
				});
			}

			if (url) {
				const loaded = page.once('Page.loadEventFired', timeoutMs);
				await page.send('Page.navigate', { url });
				await loaded;
			}

			async function evaluate(fnOrExpr, ...evalArgs) {
				const expression = typeof fnOrExpr === 'function'
					? `(${fnOrExpr.toString()})(...${JSON.stringify(evalArgs)})`
					: String(fnOrExpr);

				const res = await page.send('Runtime.evaluate', {
					expression,
					awaitPromise: true,
					returnByValue: true,
				}, timeoutMs);

				if (res.exceptionDetails) {
					throw new Error(formatRemoteException(res.exceptionDetails));
				}
				return res.result?.value;
			}

			async function getMetrics() {
				const { metrics } = await page.send('Performance.getMetrics');
				const map = {};
				for (const entry of metrics || []) {
					map[entry.name] = entry.value;
				}
				return map;
			}

			async function collectGarbage(cycles = 3) {
				for (let i = 0; i < cycles; i += 1) {
					await evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
					await page.send('HeapProfiler.collectGarbage');
				}
				await evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
			}

			async function listenerCounts(expressions) {
				const counts = {};
				for (const [label, expr] of Object.entries(expressions)) {
					const evalRes = await page.send('Runtime.evaluate', {
						expression: expr,
						returnByValue: false,
					}, timeoutMs);
					const objectId = evalRes.result?.objectId;
					if (!objectId) {
						counts[label] = 0;
						continue;
					}
					try {
						const { listeners } = await page.send('DOMDebugger.getEventListeners', { objectId }, timeoutMs);
						counts[label] = Array.isArray(listeners) ? listeners.length : 0;
					} finally {
						try {
							await page.send('Runtime.releaseObject', { objectId }, timeoutMs);
						} catch {
							// ignore
						}
					}
				}
				return counts;
			}

			function getErrors() {
				return [...errors];
			}

			function clearErrors() {
				errors.length = 0;
			}

			async function close() {
				if (sandboxClosed) return;
				sandboxClosed = true;
				unbindException();
				if (targetId) {
					try {
						await cdp.send('Target.closeTarget', { targetId });
					} catch {
						// ignore
					}
				}
				try {
					await cdp.send('Target.disposeBrowserContext', { browserContextId });
				} catch {
					// ignore
				}
			}

			return {
				browserContextId,
				targetId,
				sessionId,
				evaluate,
				getMetrics,
				collectGarbage,
				listenerCounts,
				getErrors,
				clearErrors,
				close,
			};
		} catch (err) {
			unbindException();
			if (targetId) {
				try {
					await cdp.send('Target.closeTarget', { targetId });
				} catch {
					// ignore
				}
			}
			try {
				await cdp.send('Target.disposeBrowserContext', { browserContextId });
			} catch {
				// ignore
			}
			throw err;
		}
	}

	async function close() {
		if (closed) {
			await removeDirWithRetries(profileDir);
			return;
		}
		closed = true;
		process.off('exit', emergencyKill);
		process.off('SIGINT', onSigint);
		process.off('SIGTERM', onSigterm);

		try {
			await cdp.send('Browser.close', {}, undefined, 3000);
		} catch {
			// process kill below covers fallback
		}
		cdp.close();

		if (child.exitCode === null) {
			const exited = new Promise(resolve => {
				const timer = setTimeout(() => {
					try {
						child.kill('SIGKILL');
					} catch {
						// ignore
					}
					resolve();
				}, 2000);
				child.once('exit', () => {
					clearTimeout(timer);
					resolve();
				});
			});
			await exited;
		}

		await removeDirWithRetries(profileDir);
	}

	return {
		executablePath: browserBin,
		profileDir,
		getVersion,
		newSandbox,
		close,
	};
}
