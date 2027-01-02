import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { setupSuite } from './helpers.js';

const { config, getRefInfo, withSandbox } = setupSuite();

const DIST_DIR = path.join(config.repoRoot, 'dist');
const LOADER_PATH = path.join(DIST_DIR, 'loader.min.js');
const MODULES_PATH = path.join(DIST_DIR, 'script.release.min.js');

describe('Built IIFE bundles — smoke contracts', () => {
	it('loads dist/loader.min.js and dist/script.release.min.js cleanly in Chromium with a mock host', async (t) => {
		const refInfo = getRefInfo();
		if (refInfo.ref !== 'worktree') {
			t.skip(`Built bundle smoke only inspects worktree dist/ (got ${refInfo.label})`);
			return;
		}

		assert.equal(fs.existsSync(LOADER_PATH), true, 'Missing dist/loader.min.js — run npm run build first');
		assert.equal(fs.existsSync(MODULES_PATH), true, 'Missing dist/script.release.min.js — run npm run build first');

		const loaderCode = fs.readFileSync(LOADER_PATH, 'utf8');
		const modulesCode = fs.readFileSync(MODULES_PATH, 'utf8');

		assert.match(loaderCode, /^"use strict";/, 'dist/loader.min.js must emit strict mode');
		assert.match(modulesCode, /^"use strict";/, 'dist/script.release.min.js must emit strict mode');

		await withSandbox(async (sandbox) => {
			const result = await sandbox.evaluate(async (loaderSrc, modulesSrc) => {
				const store = new Map([
					['SeveritiumTelemetryEnabled', false],
					['SeveritiumClientId', 'smoke-test-client'],
					['SeveritiumVersion', '1.11.0'],
					['SeveritiumSeason', 'Winter'],
					['SeveritiumCSS', { main: 'body { --sv-smoke: 1; }' }],
					['SeveritiumIcons', { main: ':root { --sv-smoke-icon: none; }' }],
					['SeveritiumJS', { main: modulesSrc }],
					['SeveritiumThemes', {
						selected: 'default',
						themes: { default: { name: 'Default', variables: { '--severitium-main-color': '#e94343' } } }
					}],
					['SeveritiumImages', {}]
				]);

				const fetches = [];
				let readyFired = false;
				document.addEventListener('severitium:ready', () => { readyFired = true; }, { once: true });

				window.addEventListener('severitium:store:get', (ev) => {
					const { id, key, default: def } = ev.detail || {};
					const value = store.has(key) ? store.get(key) : def;
					window.dispatchEvent(new CustomEvent('severitium:store:response', { detail: { id, value } }));
				});

				window.addEventListener('severitium:store:set', (ev) => {
					const { id, key, value } = ev.detail || {};
					store.set(key, value);
					if (id) {
						window.dispatchEvent(new CustomEvent('severitium:store:set:response', { detail: { id } }));
					}
				});

				window.addEventListener('severitium:fetch', (ev) => {
					const { id, url, format } = ev.detail || {};
					fetches.push(url);
					if (url.includes('ImageModules.json')) {
						window.dispatchEvent(new CustomEvent('severitium:fetch:response', { detail: { id, data: [] } }));
						return;
					}
					if (url.includes('variables.json')) {
						window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
							detail: { id, data: { version: '1.11.0', variables: { '--severitium-main-color': '#e94343' } } }
						}));
						return;
					}
					if (url.includes('script.release.min.js')) {
						window.dispatchEvent(new CustomEvent('severitium:fetch:response', { detail: { id, data: modulesSrc } }));
						return;
					}
					window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
						detail: { id, data: format === 'json' ? {} : '' }
					}));
				});

				Object.defineProperty(window, '__SEVERITIUM__', {
					value: Object.freeze({ version: '1.11.0', bridgeAck: true }),
					writable: false,
					configurable: false
				});

				const script = document.createElement('script');
				script.textContent = loaderSrc;
				document.body.appendChild(script);

				const deadline = Date.now() + 8000;
				while ((!readyFired || !window.Severitium) && Date.now() < deadline) {
					await new Promise(r => setTimeout(r, 25));
				}

				const injectedScript = document.querySelector('script[data-resource="SeveritiumJS"]');
				const injectedCss = document.querySelector('style[data-resource="SeveritiumCSS"]');
				const injectedTheme = document.querySelector('style[data-resource="SeveritiumTheme"]');

				return {
					readyFired,
					hasSeveritiumApi: typeof window.Severitium?.reloadResources === 'function',
					hasNuntaria: typeof window.Nuntaria === 'function' || typeof window.Nuntaria === 'object',
					hasBreeziumSelect: typeof window.BreeziumSelect === 'function',
					hasColoris: typeof window.Coloris === 'function' || typeof window.Coloris === 'object',
					hasInjectedScript: Boolean(injectedScript),
					hasInjectedCss: Boolean(injectedCss),
					hasInjectedTheme: Boolean(injectedTheme),
					fetchesCount: fetches.length,
				};
			}, loaderCode, modulesCode);

			assert.equal(result.readyFired, true, 'Expected severitium:ready event');
			assert.equal(result.hasSeveritiumApi, true, 'Expected window.Severitium.reloadResources');
			assert.equal(result.hasNuntaria, true, 'Expected window.Nuntaria from loader bundle');
			assert.equal(result.hasBreeziumSelect, true, 'Expected window.BreeziumSelect from modules bundle');
			assert.equal(result.hasColoris, true, 'Expected window.Coloris from modules bundle');
			assert.equal(result.hasInjectedScript, true, 'Expected script[data-resource="SeveritiumJS"]');
			assert.equal(result.hasInjectedCss, true, 'Expected style[data-resource="SeveritiumCSS"]');
			assert.equal(result.hasInjectedTheme, true, 'Expected style[data-resource="SeveritiumTheme"]');
		});
	});
});
