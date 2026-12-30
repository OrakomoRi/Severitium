import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setupSuite } from './helpers.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const suite = setupSuite();

describe('P0 regressions & Battle HUD contracts', () => {
	it('BattleInfo re-tags data-state="copied" on repeated <p> class toggles after initial rule insert', async t => {
		const moduleUrl = suite.requireModule(t, 'src/modules/ProBattles/BattleInfo/BattleInfo.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { flushMutationFrame } = await import(dUrl);
				await import(mUrl);

				const style = document.createElement('style');
				document.head.appendChild(style);
				style.sheet.insertRule('.copied-cls { color: rgb(162, 255, 106); }', 0);

				const invite = document.createElement('div');
				invite.className = 'BattleInfoComponentStyle-invite';
				const block = document.createElement('div');
				const p = document.createElement('p');
				block.appendChild(p);
				invite.appendChild(block);
				document.body.appendChild(invite);
				await flushMutationFrame();
				const initial = block.getAttribute('data-state');

				// First click
				p.className = 'copied-cls';
				await flushMutationFrame();
				const first = block.getAttribute('data-state');

				// Reset
				p.className = '';
				await flushMutationFrame();
				const reset = block.getAttribute('data-state');

				// Second click (no new insertRule — purely class toggle on <p>)
				p.className = 'copied-cls';
				await flushMutationFrame();
				const second = block.getAttribute('data-state');

				return { initial, first, reset, second };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.initial, '');
			assert.equal(res.first, 'copied');
			assert.equal(res.reset, '');
			assert.equal(res.second, 'copied');
		});
	});

	it('PlayerContextMenu tags .red before cloning and cleans up cloned modal even without animationend', async t => {
		const moduleUrl = suite.requireModule(t, 'src/modules/General/PlayerContextMenu/PlayerContextMenu.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { flushMutationFrame } = await import(dUrl);
				await import(mUrl);

				const modalRoot = document.createElement('div');
				modalRoot.id = 'modal-root';
				document.body.appendChild(modalRoot);

				const wrapper = document.createElement('div');
				const menu = document.createElement('div');
				menu.className = 'ContextMenuStyle-menu';
				const item = document.createElement('div');
				const span = document.createElement('span');
				span.style.color = 'rgb(255, 124, 124)';
				span.textContent = 'Kick';
				item.appendChild(span);
				menu.appendChild(item);
				wrapper.appendChild(menu);
				modalRoot.appendChild(wrapper);
				await flushMutationFrame();

				// Close original menu -> clone is mounted with fadeOutDown
				wrapper.remove();
				await flushMutationFrame();

				const clone = modalRoot.querySelector('.cloned');
				const cloneItemHasRed = Boolean(clone?.querySelector('.ContextMenuStyle-menu > div.red'));

				// Wait beyond fallback cleanup timer (no CSS animation fires in empty sandbox)
				await new Promise(resolve => setTimeout(resolve, 700));
				const cloneRemaining = Boolean(modalRoot.querySelector('.cloned'));

				return { cloneItemHasRed, cloneRemaining };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.cloneItemHasRed, true);
			assert.equal(res.cloneRemaining, false);
		});
	});

	it('ScrollingCards tags data-empty="true" for 0 count and clears when count updates', async t => {
		const moduleUrl = suite.requireModule(t, 'src/modules/General/ScrollingCards/ScrollingCards.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { flushMutationFrame } = await import(dUrl);
				await import(mUrl);

				const style = document.createElement('style');
				document.head.appendChild(style);
				style.sheet.insertRule('.zero-bg { background-color: rgba(255, 255, 255, 0.25); }', 0);

				const count = document.createElement('div');
				count.className = 'ScrollingCardsComponentStyle-cardCount zero-bg';
				count.innerHTML = '<p>0</p>';
				document.body.appendChild(count);
				await flushMutationFrame();
				const whenZero = count.getAttribute('data-empty');

				count.innerHTML = '<p>5</p>';
				count.className = 'ScrollingCardsComponentStyle-cardCount';
				await flushMutationFrame();
				const whenNonZero = count.getAttribute('data-empty');

				return { whenZero, whenNonZero };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.whenZero, 'true');
			assert.equal(res.whenNonZero, '');
		});
	});

	it('PlayButton cancels queued rAF and clears inline transition on re-enable', async t => {
		const moduleUrl = suite.requireModule(t, 'src/modules/Lobby/PlayButton/PlayButton.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { flushMutationFrame } = await import(dUrl);
				await import(mUrl);

				const btn = document.createElement('div');
				btn.className = 'MainScreenComponentStyle-playButtonContainer MainScreenComponentStyle-disabledButtonPlay';
				document.body.appendChild(btn);
				await flushMutationFrame();
				await flushMutationFrame();
				const whileDisabled = btn.style.transition;

				btn.className = 'MainScreenComponentStyle-playButtonContainer';
				await flushMutationFrame();
				const afterEnabled = btn.style.transition;

				return { whileDisabled, afterEnabled };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.match(res.whileDisabled, /background-position/);
			assert.equal(res.afterEnabled, '');
		});
	});

	it('BattleList clears stuck row options when scrollable ancestor scrolls', async t => {
		const moduleUrl = suite.requireModule(t, 'src/modules/ProBattles/BattleList/BattleList.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { flushMutationFrame } = await import(dUrl);
				await import(mUrl);

				const scroller = document.createElement('div');
				scroller.className = 'ScrollBarStyle-itemsWrapper';
				const table = document.createElement('table');
				table.className = 'ProBattlesComponentStyle-table';
				const tbody = document.createElement('tbody');
				const tr = document.createElement('tr');
				tr.className = 'modeLimitIcon';
				const td = document.createElement('td');
				td.className = 'ProBattlesComponentStyle-cellName';
				const opt = document.createElement('div');
				opt.className = 'ProBattlesComponentStyle-iconOptions';
				td.appendChild(opt);
				tr.appendChild(td);
				tbody.appendChild(tr);
				table.appendChild(tbody);
				scroller.appendChild(table);
				document.body.appendChild(scroller);
				await flushMutationFrame();

				let mouseoutCount = 0;
				tr.addEventListener('mouseout', () => { mouseoutCount++; });
				tr.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
				scroller.dispatchEvent(new Event('scroll'));
				await flushMutationFrame();

				return { mouseoutCount };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.ok(res.mouseoutCount >= 1);
		});
	});

	it('Static CSS invariants: 0 ksc selectors across src/modules and 0 backdrop-filter in live combat HUD', () => {
		const modulesDir = path.join(REPO_ROOT, 'src', 'modules');
		const cssFiles = [];
		const walk = dir => {
			for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
				const full = path.join(dir, entry.name);
				if (entry.isDirectory()) walk(full);
				else if (entry.name.endsWith('.css')) cssFiles.push(full);
			}
		};
		walk(modulesDir);

		const kscHits = [];
		for (const file of cssFiles) {
			const stripped = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
			if (/\[class\*=['"]ksc['"]|\.ksc-/i.test(stripped)) {
				kscHits.push(path.relative(REPO_ROOT, file));
			}
		}
		assert.deepEqual(kscHits, [], `Unexpected ksc selectors found in: ${kscHits.join(', ')}`);

		for (const rel of ['src/modules/Battle/BattleHud/BattleHud.css', 'src/modules/Battle/BattleChat/BattleChat.css']) {
			const stripped = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
			assert.equal(/backdrop-filter/i.test(stripped), false, `${rel} must not use backdrop-filter in live combat`);
		}

		const pauseCss = fs.readFileSync(path.join(REPO_ROOT, 'src/modules/Battle/BattlePause/BattlePause.css'), 'utf8');
		assert.match(pauseCss, /\.BattlePauseMenuComponentStyle-container:empty/);
		assert.doesNotMatch(pauseCss, /\.BattlePauseMenuComponentStyle-container:last-child/);

		const tabCss = fs.readFileSync(path.join(REPO_ROOT, 'src/modules/Battle/BattleTab/TabContainer/TabContainer.css'), 'utf8');
		assert.doesNotMatch(tabCss, /selectedRowBackGround[\s\S]{0,300}color:\s*inherit/i);
		assert.match(tabCss, /\.BattleTabStatisticComponentStyle-commonContainerIconOptions > div[\s\S]{0,160}cursor:\s*default/);

		const battleListCss = fs.readFileSync(path.join(REPO_ROOT, 'src/modules/ProBattles/BattleList/BattleList.css'), 'utf8');
		assert.doesNotMatch(battleListCss, /ourBattle'i\][\s\S]{0,220}background-color:\s*var\(--sv-battle-name\)/);

		const mainMenuCss = fs.readFileSync(path.join(REPO_ROOT, 'src/modules/Lobby/MainMenu/MainMenu.css'), 'utf8');
		assert.match(mainMenuCss, /\.MainScreenComponentStyle-gradientBlockRight[\s\S]{0,250}linear-gradient\(90deg/);

		const holidaysJs = fs.readFileSync(path.join(REPO_ROOT, 'src/modules/_easter-eggs/Holidays/Holidays.js'), 'utf8');
		assert.match(holidaysJs, /--severitium-holidays-\$\{next\.attr\}-corner-top-\$\{garageAsset\}-icon/);

		const loadingJs = fs.readFileSync(path.join(REPO_ROOT, 'src/modules/General/LoadingScreen/LoadingScreen.js'), 'utf8');
		assert.doesNotMatch(loadingJs, /\.replaceWith\(/);
	});

	it('Holidays preset selectors are all valid CSS4 in real Chromium (no nested :has SyntaxError)', async t => {
		const presetUrl = suite.requireModule(t, 'src/modules/_easter-eggs/Holidays/presets/newyear.js');
		if (!presetUrl) return;
		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (pUrl) => {
				const { NEW_YEAR_PRESET } = await import(pUrl);
				const invalid = [];
				for (const slot of NEW_YEAR_PRESET.slots) {
					try {
						document.querySelectorAll(slot.selector);
					} catch (err) {
						invalid.push({ key: slot.key, error: String(err.message || err) });
					}
				}
				return { count: NEW_YEAR_PRESET.slots.length, invalid };
			}, presetUrl);

			assert.ok(res.count >= 10);
			assert.deepEqual(res.invalid, []);
		});
	});

	it('MutationHandler flushes watched mutations in a microtask before the next animation frame (zero-flicker)', async t => {
		const moduleUrl = suite.requireModule(t, 'src/libs/modules/MutationHandler/MutationHandler.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl) => {
				const { watchElement } = await import(mUrl);
				let taggedBeforeRaf = false;
				watchElement('.zf-item', el => {
					el.dataset.state = 'ready';
				});

				const el = document.createElement('div');
				el.className = 'zf-item';
				document.body.appendChild(el);

				// Wait strictly for microtasks (NOT requestAnimationFrame!)
				await Promise.resolve();
				await Promise.resolve();
				taggedBeforeRaf = el.dataset.state === 'ready';
				return { taggedBeforeRaf };
			}, moduleUrl);

			assert.equal(res.taggedBeforeRaf, true);
		});
	});

	it('StyleRuleInterceptor ignores mirror stylesheets marked dataset.severitiumMirror="1"', async t => {
		const moduleUrl = suite.requireModule(t, 'src/libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl) => {
				const { createRuleWatcher } = await import(mUrl);
				let hits = 0;
				const watcher = createRuleWatcher({
					values: ['rgb(1, 2, 3)'],
					properties: ['color'],
				});
				watcher.onInsert(() => { hits += 1; });

				const mirror = document.createElement('style');
				mirror.dataset.severitiumMirror = '1';
				document.head.appendChild(mirror);
				mirror.sheet.insertRule('.mirrored-cls { color: rgb(1, 2, 3); }', 0);

				const normal = document.createElement('style');
				document.head.appendChild(normal);
				normal.sheet.insertRule('.normal-cls { color: rgb(1, 2, 3); }', 0);

				watcher.destroy();
				return { hits };
			}, moduleUrl);

			assert.equal(res.hits, 1);
		});
	});

	it('ResourceLoader._requiresIcons keeps icons optional for legacy 1.9.x hosts and critical for 1.10.0+', async t => {
		const moduleUrl = suite.requireModule(t, 'src/core/ResourceLoader.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl) => {
				const { ResourceLoader } = await import(mUrl);
				const logger = { log() {} };
				const v193 = new ResourceLoader('1.9.3', 'Winter', logger);
				const v110 = new ResourceLoader('1.10.0', 'Winter', logger);
				const v111 = new ResourceLoader('1.11.0', 'Winter', logger);
				return {
					v193: v193._requiresIcons(),
					v110: v110._requiresIcons(),
					v111: v111._requiresIcons(),
				};
			}, moduleUrl);

			assert.equal(res.v193, false);
			assert.equal(res.v110, true);
			assert.equal(res.v111, true);
		});
	});

	it('General/LoadingScreen zeros canvas backing store on unmount and avoids per-frame clientWidth reads', async t => {
		const moduleUrl = suite.requireModule(t, 'src/modules/General/LoadingScreen/LoadingScreen.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { settleFrames } = await import(dUrl);
				await import(mUrl);

				const loader = document.createElement('div');
				loader.className = 'LobbyLoaderComponentStyle-container';
				loader.style.width = '640px';
				loader.style.height = '360px';
				document.body.appendChild(loader);
				await settleFrames(3);

				const canvas = loader.querySelector('.severitium-star-canvas');
				const mountedSize = canvas ? [canvas.width, canvas.height] : null;

				let widthReadsDuringDraw = 0;
				const origDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
				Object.defineProperty(loader, 'clientWidth', {
					configurable: true,
					get() {
						widthReadsDuringDraw += 1;
						return origDesc.get.call(this);
					},
				});

				await settleFrames(5);
				delete loader.clientWidth;

				loader.remove();
				await settleFrames(2);
				const unmountedSize = canvas ? [canvas.width, canvas.height] : null;

				return { mountedSize, widthReadsDuringDraw, unmountedSize };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res.mountedSize, [640, 360]);
			assert.equal(res.widthReadsDuringDraw, 0);
			assert.deepEqual(res.unmountedSize, [0, 0]);
		});
	});

	it('General/LoadingScreen replaces progress visuals without detaching React-owned nodes', async t => {
		const moduleUrl = suite.requireModule(t, 'src/modules/General/LoadingScreen/LoadingScreen.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { settleFrames } = await import(dUrl);
				await import(mUrl);

				const host = document.createElement('div');
				const img = document.createElement('img');
				img.className = 'ApplicationLoaderComponentStyle-loader';
				host.appendChild(img);
				document.body.appendChild(host);
				await settleFrames(2);

				const stillConnected = img.isConnected && img.parentElement === host;
				const hasHiddenClass = img.classList.contains('severitium-hidden-progress');
				const hasCustomBar = Boolean(host.querySelector(':scope > .severitium-progress'));

				// React removing its own <img> must not throw and must clean up our sibling bar
				host.removeChild(img);
				await settleFrames(2);
				const barCleanedUp = !host.querySelector(':scope > .severitium-progress');

				host.remove();
				return { stillConnected, hasHiddenClass, hasCustomBar, barCleanedUp };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.stillConnected, true);
			assert.equal(res.hasHiddenClass, true);
			assert.equal(res.hasCustomBar, true);
			assert.equal(res.barCleanedUp, true);
		});
	});

	it('SeveritiumInjector.injectTheme preserves valid CSS variables and blocks CSS breakout / exfil payloads', async t => {
		const moduleUrl = suite.requireModule(t, 'src/core/SeveritiumInjector.js');
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl) => {
				const { SeveritiumInjector } = await import(mUrl);
				const injector = new SeveritiumInjector({
					theme: {
						active: 'custom',
						themes: {
							custom: {
								variables: {
									'--severitium-main-color': 'rgb(233, 67, 67)',
									'--severitium-hud-blur': 'blur(.25em)',
									'severitium-border-radius': '.25rem',
									'--breakout': 'red; } body { background: url(https://evil.test) } :root { --x: 1',
									'--exfil-url': 'url(https://evil.test/leak.svg)',
									'--import-attack': '@import "https://evil.test/a.css"',
									'--comment-break': 'red /* comment */',
									'--bad; } body { display: none': 'red',
								},
							},
						},
					},
				});

				injector.applyTheme();
				const style = document.querySelector('style[data-resource="SeveritiumTheme"]');
				return { css: style ? style.textContent : '' };
			}, moduleUrl);

			assert.match(res.css, /--severitium-main-color:\s*rgb\(233, 67, 67\);/);
			assert.match(res.css, /--severitium-hud-blur:\s*blur\(\.25em\);/);
			assert.match(res.css, /--severitium-border-radius:\s*\.25rem;/);
			assert.doesNotMatch(res.css, /evil\.test/i);
			assert.doesNotMatch(res.css, /url\s*\(/i);
			assert.doesNotMatch(res.css, /@import/i);
			assert.doesNotMatch(res.css, /--breakout|--exfil-url|--import-attack|--comment-break|--bad/);
		});
	});

	it('ChangelogService.parse escapes raw HTML and attribute breakout payloads in Markdown', async () => {
		const { default: ChangelogService } = await import('../../site/js/services/ChangelogService.js');
		const svc = new ChangelogService();
		const md = [
			'## [1.11.0<script>alert(1)</script>] - 2026-12-30<img src=x onerror=alert(2)>',
			'### Added" onclick="alert(3)',
			'- Safe item with <img src=x onerror=alert(4)> & "quotes"',
		].join('\n');

		const html = svc.parse(md);
		assert.doesNotMatch(html, /<script/i);
		assert.doesNotMatch(html, /<img/i);
		assert.doesNotMatch(html, /onclick="/i);
		assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
		assert.match(html, /&lt;img src=x onerror=alert\(4\)&gt;/);
	});

	it('Host boot curtain stays below .Severitium--loading-screen (z-index < 8000) and dismisses on loading-screen mount even without severitium:ready', async () => {
		const hostFiles = [
			'release/severitium.user.js',
			'release/severitium.client.js',
			'dev/severitium.dev.user.js',
		];

		for (const rel of hostFiles) {
			const src = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
			const match = src.match(/html::before\{[^}]*z-index:\s*(\d+)/);
			assert.ok(match, `${rel} must define html::before z-index in boot curtain`);
			const zIndex = Number(match[1]);
			assert.ok(zIndex > 0 && zIndex < 8000, `${rel} boot curtain z-index (${zIndex}) must be < 8000 so .Severitium--loading-screen is never obscured`);
			assert.match(src, /Severitium--loading-screen/, `${rel} must dismiss boot curtain when .Severitium--loading-screen mounts (backward compatible with older loaders)`);
		}

		// Verify prerelease loader isolation in release hosts + CI + prune allowlist
		const userSrc = fs.readFileSync(path.join(REPO_ROOT, 'release/severitium.user.js'), 'utf8');
		const clientSrc = fs.readFileSync(path.join(REPO_ROOT, 'release/severitium.client.js'), 'utf8');
		assert.match(userSrc, /\/versions\/\$\{STABLE_BASE\}\/\$\{SCRIPT_VERSION\}\/loader\.min\.js/);
		assert.match(clientSrc, /\/versions\/\$\{STABLE_BASE\}\/\$\{CLIENT_VERSION\}\/loader\.min\.js/);

		const workflow = fs.readFileSync(path.join(REPO_ROOT, '.github/workflows/auto-build-and-release.yml'), 'utf8');
		assert.match(workflow, /\$\{TARGET_DIR\}\/loader\.min\.js/);

		const pruneSrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts/ci/prune-builds.mjs'), 'utf8');
		assert.match(pruneSrc, /'loader\.min\.js'/);

		// Behavioral verification in real Chromium: boot curtain clears as soon as .Severitium--loading-screen mounts even without severitium:ready
		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (userScriptSrc) => {
				const fnStart = userScriptSrc.indexOf('const BOOT_CURTAIN_ID');
				const fnEnd = userScriptSrc.indexOf('const ALLOWED_FETCH_HOSTS');
				const curtainSnippet = userScriptSrc.slice(fnStart, fnEnd);
				new Function(curtainSnippet)();

				const beforeMounted = Boolean(document.getElementById('severitium-boot-curtain'));
				const beforeZ = getComputedStyle(document.documentElement, '::before').zIndex;

				const screen = document.createElement('div');
				screen.className = 'Severitium--loading-screen';
				document.body.appendChild(screen);

				await Promise.resolve();
				await Promise.resolve();

				const afterMounted = Boolean(document.getElementById('severitium-boot-curtain'));
				return { beforeMounted, beforeZ, afterMounted };
			}, userSrc);

			assert.equal(res.beforeMounted, true);
			assert.equal(res.beforeZ, '7999');
			assert.equal(res.afterMounted, false);
		});
	});
});
