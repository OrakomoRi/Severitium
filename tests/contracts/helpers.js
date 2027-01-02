import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { launchBrowser } from '../harness/browser.js';
import { resolveConfig } from '../harness/config.js';
import { startModuleServer } from '../harness/module-server.js';

/**
 * Set up a shared module server and headless browser for a contract test file,
 * creating an isolated BrowserContext sandbox for each test case.
 *
 * @param {string[]} [argv]
 */
export function setupSuite(argv = process.argv.slice(2)) {
	const config = resolveConfig(argv);
	let server = null;
	let browser = null;
	let refInfo = null;

	before(async () => {
		server = await startModuleServer({ repoRoot: config.repoRoot });
		refInfo = server.sourceProvider.resolveRefInfo(config.ref);
		browser = await launchBrowser({
			executablePath: config.browser,
			tmpDir: config.tmpDir,
			timeoutMs: config.timeout,
		});
	});

	after(async () => {
		if (browser) await browser.close();
		if (server) await server.close();
	});

	function requireModule(t, relPath) {
		if (!server.hasModule(config.ref, relPath)) {
			if (refInfo.ref === 'worktree') {
				assert.fail(`Required module ${relPath} is missing in worktree`);
			}
			t.skip(`Module ${relPath} does not exist at ${refInfo.label}`);
			return null;
		}
		return server.moduleUrl(config.ref, relPath);
	}

	async function withSandbox(options, fn) {
		const opts = typeof options === 'function' ? {} : (options || {});
		const callback = typeof options === 'function' ? options : fn;
		const sandbox = await browser.newSandbox({
			url: server.sandboxUrl(config.ref),
			probe: opts.probe !== false,
		});

		const ctx = {
			...sandbox,
			ref: config.ref,
			refInfo,
			moduleUrl: relPath => server.moduleUrl(config.ref, relPath),
			runtimeUrl: name => server.runtimeUrl(name),
			hasModule: relPath => server.hasModule(config.ref, relPath),
		};

		let testFailed = false;
		try {
			return await callback(ctx);
		} catch (err) {
			testFailed = true;
			throw err;
		} finally {
			const errors = sandbox.getErrors();
			await sandbox.close();
			if (!testFailed) {
				assert.deepEqual(errors, [], 'Unexpected browser runtime exceptions');
			}
		}
	}

	return {
		config,
		getRefInfo: () => refInfo,
		requireModule,
		withSandbox,
	};
}
