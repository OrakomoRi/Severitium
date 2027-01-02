import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildBundleInMemory } from '../../scripts/build-js/build-js.mjs';
import { setupSuite } from './helpers.js';

const { config, getRefInfo, requireModule, withSandbox } = setupSuite();

let cachedDevModulesBundle = null;
let cachedProdModulesBundle = null;
let cachedProdLoaderBundle = null;

async function getDevModulesBundle() {
	if (!cachedDevModulesBundle) {
		cachedDevModulesBundle = await buildBundleInMemory('modules', { devHmr: true });
	}
	return cachedDevModulesBundle;
}

async function getProdModulesBundle() {
	if (!cachedProdModulesBundle) {
		cachedProdModulesBundle = await buildBundleInMemory('modules', { devHmr: false });
	}
	return cachedProdModulesBundle;
}

async function getProdLoaderBundle() {
	if (!cachedProdLoaderBundle) {
		cachedProdLoaderBundle = await buildBundleInMemory('loader', { devHmr: false });
	}
	return cachedProdLoaderBundle;
}

function walkJsFiles(dir, acc = []) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) walkJsFiles(full, acc);
		else if ((entry.name.endsWith('.js') || entry.name.endsWith('.ts')) && !entry.name.endsWith('.d.ts')) {
			acc.push(full);
		}
	}
	return acc;
}

describe('Live JS hot-reload — DevRuntime & module teardown contracts', () => {
	it('survives 5 consecutive swaps with constant observers, listeners, owned DOM, single insertRule wrap, and clean dispose', async (t) => {
		const refInfo = getRefInfo();
		if (refInfo.ref !== 'worktree') {
			t.skip(`Hot-reload tests inspect worktree only (got ${refInfo.label})`);
			return;
		}

		const devRuntimeUrl = requireModule(t, 'src/core/DevRuntime.js');
		if (!devRuntimeUrl) return;
		const modulesCode = await getDevModulesBundle();

		await withSandbox(async (sandbox) => {
			// Mount rich fixture representing stateful modules across the game
			await sandbox.evaluate(() => {
				localStorage.setItem('SeveritiumThemes', JSON.stringify({
					active: 'default',
					themes: {
						default: {
							id: 'default',
							name: 'Default',
							variables: {
								'--severitium-main-color': '#e94343',
								'--severitium-border-radius': '.25rem',
								'--severitium-tab-background': 'rgba(0, 0, 0, .5)',
							},
						},
					},
				}));

				document.body.innerHTML = `
					<div id="modal-root"></div>
					<div class="EntranceComponentStyle-checkbox">
						<div class="CheckBoxStyle-checkbox"><label><input type="checkbox"><span class="orig-vis"></span></label></div>
						<span class="orig-text">Remember me</span>
					</div>
					<div class="ChatComponentStyle-channels">
						<div class="ChatComponentStyle-channelsSelect"><select><option value="ru">RU</option><option value="en">EN</option></select></div>
						<div class="ChatComponentStyle-clanChannel"></div>
					</div>
					<div class="LobbyLoaderComponentStyle-container">
						<div class="LobbyLoaderComponentStyle-loaderContainer"><img src="progress.png"></div>
					</div>
					<div class="BattleResultHeaderComponentStyle-descriptionVictory">
						<div class="BattleResultHeaderComponentStyle-flashLight"></div>
						<div class="BattleResultHeaderComponentStyle-resultText">1</div>
					</div>
					<div class="ContractCardComponentStyle-card">
						<div class="-backgroundImageContain"></div>
						<div style="background: rgb(255, 204, 0);"></div>
					</div>
					<table><thead><tr><th><div class="TableComponentStyle-commonSort">
						<div class="TableComponentStyle-sortIndicatorUpDown" style="background-color: rgb(118, 255, 51);"></div>
						<div class="TableComponentStyle-sortIndicatorUpDown"></div>
					</div></th></tr></thead></table>
					<div class="SettingsComponentStyle-blockContentOptions">
						<ul class="SettingsMenuComponentStyle-menu">
							<li class="SettingsMenuComponentStyle-menuItemOptions SettingsMenuComponentStyle-activeItemOptions"><span>Game</span></li>
						</ul>
						<div class="SettingsComponentStyle-containerBlock">
							<div class="SettingsComponentStyle-scrollingMenu"></div>
						</div>
					</div>
				`;

				window.__origVis = document.querySelector('.orig-vis');
				window.__origText = document.querySelector('.orig-text');
				window.__origThemesJson = localStorage.getItem('SeveritiumThemes');
			});

			const preListeners = await sandbox.listenerCounts({
				win: 'window',
				doc: 'document',
				body: 'document.body',
				clan: 'document.querySelector(".ChatComponentStyle-clanChannel")',
				menu: 'document.querySelector(".SettingsMenuComponentStyle-menu")',
			});

			const preObservers = await sandbox.evaluate(() => window.__probe?.activeObservers ?? 0);

			// Load DevRuntime and run 1st swap
			const run1 = await sandbox.evaluate(async (rtUrl, code) => {
				const { DevRuntime } = await import(rtUrl);
				window.__rt = new DevRuntime();
				const res = window.__rt.swap(code);
				window.__insertRuleAfter1 = CSSStyleSheet.prototype.insertRule;

				// Open the ThemeSettings tab so subsequent swaps exercise carry + reopen
				const themeTab = document.querySelector('[data-module="SeveritiumSettingsTab"]');
				if (themeTab) themeTab.click();

				return {
					error: res.error ? String(res.error) : null,
					warnings: res.warnings.length,
					insertRuleLen: CSSStyleSheet.prototype.insertRule.length,
					owned: document.querySelectorAll('[data-sv-owned]').length,
					pickers: document.querySelectorAll('#clr-picker').length,
					selects: document.querySelectorAll('.breezium-select').length,
					emblems: document.querySelectorAll('.sv-battleend-emblem').length,
					progress: document.querySelectorAll('.severitium-progress').length,
					canvases: document.querySelectorAll('.severitium-star-canvas').length,
					mirrors: document.querySelectorAll('style[data-severitium="group-slots"]').length,
					themeTabs: document.querySelectorAll('[data-module="SeveritiumSettingsTab"]').length,
					themePanels: document.querySelectorAll('[data-content="theme"]').length,
					contractRarity: document.querySelector('.ContractCardComponentStyle-card')?.getAttribute('data-rarity'),
					activeSortCount: document.querySelectorAll('[data-sort-state="up"], [data-sort-state="down"]').length,
					observers: window.__probe?.activeObservers ?? 0,
				};
			}, devRuntimeUrl, modulesCode);

			assert.equal(run1.error, null);
			assert.equal(run1.warnings, 0);
			assert.equal(run1.insertRuleLen, 1);
			assert.equal(run1.pickers, 1);
			assert.equal(run1.selects, 2); // chat + ThemeSettings
			assert.equal(run1.emblems, 1);
			assert.equal(run1.progress, 1);
			assert.equal(run1.canvases, 1);
			assert.equal(run1.mirrors, 1);
			assert.equal(run1.themeTabs, 1);
			assert.equal(run1.themePanels, 1);
			assert.equal(run1.activeSortCount, 1);

			const run1Listeners = await sandbox.listenerCounts({
				win: 'window',
				doc: 'document',
				body: 'document.body',
				clan: 'document.querySelector(".ChatComponentStyle-clanChannel")',
				menu: 'document.querySelector(".SettingsMenuComponentStyle-menu")',
			});

			// Execute 4 more swaps (5 total)
			for (let i = 2; i <= 5; i += 1) {
				const snap = await sandbox.evaluate((code) => {
					const res = window.__rt.swap(code);
					return {
						error: res.error ? String(res.error) : null,
						warnings: res.warnings.length,
						sameInsertRule: CSSStyleSheet.prototype.insertRule === window.__insertRuleAfter1,
						owned: document.querySelectorAll('[data-sv-owned]').length,
						pickers: document.querySelectorAll('#clr-picker').length,
						selects: document.querySelectorAll('.breezium-select').length,
						emblems: document.querySelectorAll('.sv-battleend-emblem').length,
						progress: document.querySelectorAll('.severitium-progress').length,
						canvases: document.querySelectorAll('.severitium-star-canvas').length,
						mirrors: document.querySelectorAll('style[data-severitium="group-slots"]').length,
						themeTabs: document.querySelectorAll('[data-module="SeveritiumSettingsTab"]').length,
						themePanels: document.querySelectorAll('[data-content="theme"]').length,
						contractRarity: document.querySelector('.ContractCardComponentStyle-card')?.getAttribute('data-rarity'),
						activeSortCount: document.querySelectorAll('[data-sort-state="up"], [data-sort-state="down"]').length,
						themesUnchanged: localStorage.getItem('SeveritiumThemes') === window.__origThemesJson,
						observers: window.__probe?.activeObservers ?? 0,
					};
				}, modulesCode);

				assert.equal(snap.error, null, `swap #${i} errored`);
				assert.equal(snap.warnings, 0, `swap #${i} had cleanup warnings`);
				assert.equal(snap.sameInsertRule, true, `swap #${i} re-wrapped insertRule`);
				assert.equal(snap.owned, run1.owned, `swap #${i} owned count drifted`);
				assert.equal(snap.pickers, 1, `swap #${i} duplicate picker`);
				assert.equal(snap.selects, 2, `swap #${i} duplicate selects`);
				assert.equal(snap.emblems, 1, `swap #${i} duplicate emblems`);
				assert.equal(snap.progress, 1, `swap #${i} duplicate progress`);
				assert.equal(snap.canvases, 1, `swap #${i} duplicate canvases`);
				assert.equal(snap.mirrors, 1, `swap #${i} duplicate mirror styles`);
				assert.equal(snap.themeTabs, 1, `swap #${i} duplicate theme tabs`);
				assert.equal(snap.themePanels, 1, `swap #${i} theme tab did not stay open`);
				assert.equal(snap.contractRarity, run1.contractRarity, `swap #${i} lost contract rarity`);
				assert.equal(snap.activeSortCount, 1, `swap #${i} sort state drifted`);
				assert.equal(snap.themesUnchanged, true, `swap #${i} mutated SeveritiumThemes`);
				assert.equal(snap.observers, run1.observers, `swap #${i} observer count leaked`);
			}

			const run5Listeners = await sandbox.listenerCounts({
				win: 'window',
				doc: 'document',
				body: 'document.body',
				clan: 'document.querySelector(".ChatComponentStyle-clanChannel")',
				menu: 'document.querySelector(".SettingsMenuComponentStyle-menu")',
			});
			assert.deepEqual(run5Listeners, run1Listeners, 'Event listeners leaked across 5 hot-reload swaps');

			// Dispose and verify complete teardown + restoration of Entrance nodes
			const afterDispose = await sandbox.evaluate(() => {
				const warnings = window.__rt.dispose();
				return {
					warnings: warnings.length,
					owned: document.querySelectorAll('[data-sv-owned]').length,
					pickers: document.querySelectorAll('#clr-picker').length,
					selects: document.querySelectorAll('.breezium-select').length,
					emblems: document.querySelectorAll('.sv-battleend-emblem').length,
					progress: document.querySelectorAll('.severitium-progress').length,
					canvases: document.querySelectorAll('.severitium-star-canvas').length,
					mirrors: document.querySelectorAll('style[data-severitium="group-slots"]').length,
					origVisRestored: document.querySelector('.orig-vis') === window.__origVis,
					origTextRestored: document.querySelector('.orig-text') === window.__origText,
					observers: window.__probe?.activeObservers ?? 0,
				};
			});

			assert.equal(afterDispose.warnings, 0);
			assert.equal(afterDispose.owned, 0);
			assert.equal(afterDispose.pickers, 0);
			assert.equal(afterDispose.selects, 0);
			assert.equal(afterDispose.emblems, 0);
			assert.equal(afterDispose.progress, 0);
			assert.equal(afterDispose.canvases, 0);
			assert.equal(afterDispose.mirrors, 0);
			assert.equal(afterDispose.origVisRestored, true);
			assert.equal(afterDispose.origTextRestored, true);
			assert.equal(afterDispose.observers, preObservers);

			const postDisposeListeners = await sandbox.listenerCounts({
				win: 'window',
				doc: 'document',
				body: 'document.body',
				clan: 'document.querySelector(".ChatComponentStyle-clanChannel")',
				menu: 'document.querySelector(".SettingsMenuComponentStyle-menu")',
			});
			assert.deepEqual(postDisposeListeners, preListeners, 'Event listeners remained after dispose()');
		});
	});

	it('rolls back cleanly on runtime throw and recovers on the next good bundle', async (t) => {
		const refInfo = getRefInfo();
		if (refInfo.ref !== 'worktree') {
			t.skip(`Hot-reload tests inspect worktree only (got ${refInfo.label})`);
			return;
		}
		const devRuntimeUrl = requireModule(t, 'src/core/DevRuntime.js');
		if (!devRuntimeUrl) return;
		const modulesCode = await getDevModulesBundle();

		await withSandbox(async (sandbox) => {
			const res = await sandbox.evaluate(async (rtUrl, code) => {
				const { DevRuntime } = await import(rtUrl);
				const rt = new DevRuntime();
				const r1 = rt.swap(code);
				const r2 = rt.swap(`${code}\nthrow new Error("deliberate-hmr-boom");`);
				const hasBreeziumAfterThrow = typeof window.BreeziumSelect === 'function';
				const rFalsy = rt.swap(`${code}\nthrow undefined;`);
				const rSyntax = rt.swap(`${code}\nfunction (`);
				const r3 = rt.swap(code);

				// Verify shadowed timers and rAF are cancelled on dispose
				let timerFired = false;
				let rafFired = false;
				const rTimers = rt.swap(`
					setTimeout(() => { window.__svTimerFired = true; }, 20);
					requestAnimationFrame(() => { window.__svRafFired = true; });
				`);
				rt.dispose();
				await new Promise(r => setTimeout(r, 80));
				timerFired = Boolean(window.__svTimerFired);
				rafFired = Boolean(window.__svRafFired);

				return {
					r1Error: r1.error,
					r2Error: r2.error?.message || null,
					r2Restored: r2.restored,
					hasBreeziumAfterThrow,
					rFalsyFailed: rFalsy.error !== null,
					rFalsyRestored: rFalsy.restored,
					rSyntaxFailed: rSyntax.error !== null,
					rSyntaxRestored: rSyntax.restored,
					r3Error: r3.error,
					rTimersError: rTimers.error,
					timerFired,
					rafFired,
				};
			}, devRuntimeUrl, modulesCode);

			assert.equal(res.r1Error, null);
			assert.equal(res.r2Error, 'deliberate-hmr-boom');
			assert.equal(res.r2Restored, true);
			assert.equal(res.hasBreeziumAfterThrow, true);
			assert.equal(res.rFalsyFailed, true, 'throw undefined must be detected as a failure');
			assert.equal(res.rFalsyRestored, true, 'throw undefined must roll back to previous good bundle');
			assert.equal(res.rSyntaxFailed, true, 'Syntax error must be detected as a failure');
			assert.equal(res.rSyntaxRestored, true, 'Syntax error must roll back to previous good bundle');
			assert.equal(res.r3Error, null);
			assert.equal(res.rTimersError, null);
			assert.equal(res.timerFired, false, 'Shadowed setTimeout must not fire after dispose()');
			assert.equal(res.rafFired, false, 'Shadowed requestAnimationFrame must not fire after dispose()');
		});
	});

	it('keeps production builds strict and free of dev HMR code and data-sv-owned markers', async (t) => {
		const refInfo = getRefInfo();
		if (refInfo.ref !== 'worktree') {
			t.skip(`Production build checks inspect worktree only (got ${refInfo.label})`);
			return;
		}

		const prodLoader = await getProdLoaderBundle();
		assert.match(prodLoader, /^"use strict";/, 'Production loader must emit strict mode');
		assert.equal(prodLoader.includes('__dev-manifest'), false, 'Production loader must not contain __dev-manifest');
		assert.equal(prodLoader.includes('__svScope'), false, 'Production loader must not contain __svScope');
		assert.equal(prodLoader.includes('severitium-dev-status'), false, 'Production loader must not contain DevStatusBanner');

		const prodModules = await getProdModulesBundle();
		assert.match(prodModules, /^"use strict";/, 'Production modules bundle must emit strict mode');
		assert.equal(prodModules.includes('__svScope'), false, 'Production modules bundle must dead-code-eliminate __svScope');
		assert.equal(prodModules.includes('svOwned'), false, 'Production modules bundle must dead-code-eliminate svOwned');

		await withSandbox(async (sandbox) => {
			const ownedCount = await sandbox.evaluate((code) => {
				const script = document.createElement('script');
				script.textContent = code;
				document.body.appendChild(script);
				return document.querySelectorAll('[data-sv-owned]').length;
			}, prodModules);
			assert.equal(ownedCount, 0, 'Production execution without __svScope must not write data-sv-owned');
		});
	});

	it('forbids window/globalThis/self-qualified or unshadowed timers/observers in src/modules', () => {
		const roots = [
			path.join(config.repoRoot, 'src', 'modules'),
			path.join(config.repoRoot, 'src', 'libs', 'modules'),
		];
		const forbiddenRe = /\b(?:window|globalThis|self)\.(?:setTimeout|setInterval|requestAnimationFrame|queueMicrotask|MutationObserver|ResizeObserver)\b|\b(?:IntersectionObserver|requestIdleCallback)\b/;
		const offenders = [];
		for (const root of roots) {
			for (const file of walkJsFiles(root)) {
				const content = fs.readFileSync(file, 'utf8');
				if (forbiddenRe.test(content)) {
					offenders.push(path.relative(config.repoRoot, file));
				}
			}
		}
		assert.deepEqual(offenders, [], `Found bypassed/unshadowed timer or observer calls: ${offenders.join(', ')}`);
	});
});
