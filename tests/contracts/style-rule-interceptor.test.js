import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { setupSuite } from './helpers.js';

const MODULE_PATH = 'src/libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';
const suite = setupSuite();

describe('StyleRuleInterceptor — behavioral contracts', () => {
	it('resolves elements from pre-existing rules and dynamically inserted rules', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { createRuleWatcher } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);

				const sheet = createDynamicStyleSheet([
					'.hash-existing { background-color: rgb(10, 20, 30); }',
					'.hash-unrelated { background-color: rgb(99, 99, 99); }',
				]);

				const watcher = createRuleWatcher({
					values: ['rgb(10, 20, 30)', 'rgb(40, 50, 60)'],
				});

				const events = [];
				watcher.onInsert(match => events.push(match));

				const existingEl = document.createElement('div');
				existingEl.className = 'hash-existing';
				const unrelatedEl = document.createElement('div');
				unrelatedEl.className = 'hash-unrelated';

				const resolvedExisting = watcher.resolveElement(existingEl);
				const resolvedUnrelated = watcher.resolveElement(unrelatedEl);

				sheet.insertRule('.hash-late { background: linear-gradient(rgb(40, 50, 60), transparent); }');
				sheet.insertRule('.hash-late { background: linear-gradient(rgb(40, 50, 60), transparent); }');

				const lateEl = document.createElement('div');
				lateEl.className = 'hash-late';
				const resolvedLate = watcher.resolveElement(lateEl);

				return {
					resolvedExisting,
					resolvedUnrelated,
					resolvedLate,
					events,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.resolvedExisting, 'rgb(10, 20, 30)');
			assert.equal(res.resolvedUnrelated, '');
			assert.equal(res.resolvedLate, 'rgb(40, 50, 60)');
			assert.deepEqual(res.events, [
				{ value: 'rgb(40, 50, 60)', selector: '.hash-late' },
			]);
		});
	});

	it('respects properties filter, scope containment, and destroy() isolation', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { createRuleWatcher } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);

				const scopedEl = document.createElement('div');
				scopedEl.className = 't-scoped is-target';
				const outsideEl = document.createElement('div');
				outsideEl.className = 'is-outside';
				document.body.append(scopedEl, outsideEl);

				const sheet = createDynamicStyleSheet();

				const scopedWatcher = createRuleWatcher({
					values: ['rgb(1, 2, 3)'],
					properties: ['color'],
					scope: '.t-scoped',
				});
				const generalWatcher = createRuleWatcher({
					values: ['rgb(1, 2, 3)'],
					properties: ['color'],
				});

				const scopedEvents = [];
				const generalEvents = [];
				scopedWatcher.onInsert(m => scopedEvents.push(m));
				generalWatcher.onInsert(m => generalEvents.push(m));

				sheet.insertRule('.is-target { color: rgb(1, 2, 3); }');
				sheet.insertRule('.is-outside { color: rgb(1, 2, 3); }');
				sheet.insertRule('.is-target-bg { background-color: rgb(1, 2, 3); }');

				scopedWatcher.destroy();
				sheet.insertRule('.is-target-after { color: rgb(1, 2, 3); }');

				const afterEl = document.createElement('div');
				afterEl.className = 't-scoped is-target-after';

				return {
					scopedResolvedTarget: scopedWatcher.resolveElement(scopedEl),
					scopedResolvedOutside: scopedWatcher.resolveElement(outsideEl),
					scopedResolvedAfterDestroy: scopedWatcher.resolveElement(afterEl),
					generalResolvedOutside: generalWatcher.resolveElement(outsideEl),
					scopedEvents,
					generalEvents,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.scopedResolvedTarget, 'rgb(1, 2, 3)');
			assert.equal(res.scopedResolvedOutside, '');
			assert.equal(res.scopedResolvedAfterDestroy, '');
			assert.equal(res.generalResolvedOutside, 'rgb(1, 2, 3)');
			assert.deepEqual(res.scopedEvents, [
				{ value: 'rgb(1, 2, 3)', selector: '.is-target' },
			]);
			assert.deepEqual(res.generalEvents, [
				{ value: 'rgb(1, 2, 3)', selector: '.is-target' },
				{ value: 'rgb(1, 2, 3)', selector: '.is-outside' },
				{ value: 'rgb(1, 2, 3)', selector: '.is-target-after' },
			]);
		});
	});

	it('resolves simple classes, compound/grouped selectors, and preserves values priority order', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { createRuleWatcher } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);

				createDynamicStyleSheet([
					'.hash-fast { background-color: rgb(11, 22, 33); }',
					'.t-wrap > .hash-deep { background-color: rgb(44, 55, 66); }',
					'.hash-g1, .hash-g2 { background-color: rgb(77, 88, 99); }',
					'.hash-prio { background-image: radial-gradient(at 50% 0%, rgba(118, 255, 51, 0.4), rgb(118, 255, 51)); }',
				]);

				const watcher = createRuleWatcher({
					values: [
						'50% 0%, rgba(118, 255, 51',
						'rgb(118, 255, 51)',
						'rgb(11, 22, 33)',
						'rgb(44, 55, 66)',
						'rgb(77, 88, 99)',
					],
					properties: ['background-image', 'background-color'],
				});

				const fastEl = document.createElement('div');
				fastEl.className = 'other hash-fast';

				const wrap = document.createElement('div');
				wrap.className = 't-wrap';
				const deepEl = document.createElement('div');
				deepEl.className = 'hash-deep';
				wrap.appendChild(deepEl);

				const detachedDeepEl = document.createElement('div');
				detachedDeepEl.className = 'hash-deep';

				const groupEl = document.createElement('div');
				groupEl.className = 'hash-g2';

				const prioEl = document.createElement('div');
				prioEl.className = 'hash-prio';

				return {
					fast: watcher.resolveElement(fastEl),
					deep: watcher.resolveElement(deepEl),
					detachedDeep: watcher.resolveElement(detachedDeepEl),
					group: watcher.resolveElement(groupEl),
					prio: watcher.resolveElement(prioEl),
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res, {
				fast: 'rgb(11, 22, 33)',
				deep: 'rgb(44, 55, 66)',
				detachedDeep: '',
				group: 'rgb(77, 88, 99)',
				prio: '50% 0%, rgba(118, 255, 51',
			});
		});
	});

	it('keeps the host insertRule/deleteRule contract when a subscriber throws', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const reported = [];
				const origConsoleError = console.error;
				console.error = (...args) => {
					const err = args.find(a => a instanceof Error);
					if (err) reported.push(err.message);
				};

				const { createRuleWatcher } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);
				const { sheet } = createDynamicStyleSheet();

				const failing = createRuleWatcher({ values: ['rgb(9, 9, 9)'], properties: ['color'] });
				const healthy = createRuleWatcher({ values: ['rgb(9, 9, 9)'], properties: ['color'] });
				failing.onInsert(() => {
					throw new Error('subscriber failure');
				});
				const healthyEvents = [];
				healthy.onInsert(m => healthyEvents.push(m.selector));

				const index = sheet.insertRule('.iso-a { color: rgb(9, 9, 9); }', 0);
				const ruleCount = sheet.cssRules.length;

				let nativeError = null;
				try {
					sheet.insertRule('.iso-b { color: rgb(9, 9, 9); ', 99);
				} catch (e) {
					nativeError = e.name;
				}

				const el = document.createElement('div');
				el.className = 'iso-a';
				const resolvedBefore = healthy.resolveElement(el);
				sheet.deleteRule(0);
				console.error = origConsoleError;

				return {
					index,
					ruleCount,
					nativeError,
					reported,
					healthyEvents,
					resolvedBefore,
					resolvedAfterDelete: healthy.resolveElement(el),
					insertRuleLength: CSSStyleSheet.prototype.insertRule.length,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.index, 0);
			assert.equal(res.ruleCount, 1);
			assert.equal(res.nativeError, 'IndexSizeError');
			assert.deepEqual(res.reported, ['subscriber failure']);
			assert.deepEqual(res.healthyEvents, ['.iso-a']);
			assert.equal(res.resolvedBefore, 'rgb(9, 9, 9)');
			assert.equal(res.resolvedAfterDelete, '');
			assert.equal(res.insertRuleLength, 1);
		});
	});

	it('picks the highest-priority value across rules regardless of class order or cache kind', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { createRuleWatcher } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);
				const { sheet } = createDynamicStyleSheet();

				const watcher = createRuleWatcher({
					values: ['rgb(1, 1, 1)', 'rgb(2, 2, 2)', 'rgb(3, 3, 3)'],
					properties: ['color'],
				});
				const events = [];
				watcher.onInsert(m => events.push(`${m.selector}=${m.value}`));

				sheet.insertRule('.pr-low { color: rgb(3, 3, 3); }', 0);
				sheet.insertRule('.pr-high { color: rgb(1, 1, 1); }', 0);
				sheet.insertRule('.pr-mid.pr-mid { color: rgb(2, 2, 2); }', 0);
				sheet.insertRule('.pr-wrap > .pr-deep { color: rgb(1, 1, 1); }', 0);
				// Same selector arriving again with a better value replaces the cached one
				sheet.insertRule('.pr-upgrade { color: rgb(3, 3, 3); }', 0);
				sheet.insertRule('.pr-upgrade { color: rgb(2, 2, 2); }', 0);
				sheet.insertRule('.pr-upgrade { color: rgb(3, 3, 3); }', 0);

				const make = (cls, parentCls) => {
					const el = document.createElement('div');
					el.className = cls;
					if (parentCls) {
						const parent = document.createElement('div');
						parent.className = parentCls;
						parent.appendChild(el);
					}
					return el;
				};

				return {
					lowFirst: watcher.resolveElement(make('pr-low pr-high')),
					highFirst: watcher.resolveElement(make('pr-high pr-low')),
					doubledClass: watcher.resolveElement(make('pr-low pr-mid')),
					complexBeatsSimple: watcher.resolveElement(make('pr-low pr-deep', 'pr-wrap')),
					upgraded: watcher.resolveElement(make('pr-upgrade')),
					events,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.lowFirst, 'rgb(1, 1, 1)');
			assert.equal(res.highFirst, 'rgb(1, 1, 1)');
			assert.equal(res.doubledClass, 'rgb(2, 2, 2)');
			assert.equal(res.complexBeatsSimple, 'rgb(1, 1, 1)');
			assert.equal(res.upgraded, 'rgb(2, 2, 2)');
			assert.deepEqual(res.events.filter(e => e.startsWith('.pr-upgrade')), [
				'.pr-upgrade=rgb(3, 3, 3)',
				'.pr-upgrade=rgb(2, 2, 2)',
			]);
		});
	});

	it('ignores interaction-only and pseudo-element rules but keeps structural pseudo-classes', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { createRuleWatcher } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);
				const { sheet } = createDynamicStyleSheet();

				const watcher = createRuleWatcher({ values: ['rgb(7, 7, 7)'], properties: ['color'] });
				const events = [];
				watcher.onInsert(m => events.push(m.selector));

				sheet.insertRule('.ps-btn.ps-btn:focus { color: rgb(7, 7, 7); }', 0);
				sheet.insertRule('.ps-btn:hover { color: rgb(7, 7, 7); }', 0);
				sheet.insertRule('.ps-btn::before { color: rgb(7, 7, 7); }', 0);
				sheet.insertRule('.ps-list > .ps-item:last-child { color: rgb(7, 7, 7); }', 0);

				const btn = document.createElement('button');
				btn.className = 'ps-btn';
				document.body.appendChild(btn);
				btn.focus();

				const list = document.createElement('div');
				list.className = 'ps-list';
				list.innerHTML = '<div class="ps-item"></div><div class="ps-item"></div>';
				document.body.appendChild(list);

				return {
					focused: document.activeElement === btn,
					btn: watcher.resolveElement(btn),
					first: watcher.resolveElement(list.firstElementChild),
					last: watcher.resolveElement(list.lastElementChild),
					events,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.focused, true);
			assert.equal(res.btn, '');
			assert.equal(res.first, '');
			assert.equal(res.last, 'rgb(7, 7, 7)');
			assert.deepEqual(res.events, ['.ps-list > .ps-item:last-child']);
		});
	});

	it('bindInsert re-tags elements already in the DOM, including structural selectors', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const mod = await import(mUrl);
				if (typeof mod.bindInsert !== 'function') return { skipped: true };
				const { createDynamicStyleSheet } = await import(dUrl);
				const { sheet } = createDynamicStyleSheet();

				const list = document.createElement('div');
				list.className = 'bi-list';
				list.innerHTML = '<div class="bi-item"></div><div class="bi-item"></div>';
				document.body.appendChild(list);

				const watcher = mod.createRuleWatcher({ values: ['rgb(5, 5, 5)'], properties: ['color'] });
				mod.bindInsert(watcher, '.bi-list > .bi-item', el => {
					el.dataset.state = watcher.resolveElement(el) ? 'on' : '';
				});

				sheet.insertRule('.bi-list > .bi-item:nth-child(2) { color: rgb(5, 5, 5); }', 0);

				return [...list.children].map(el => el.dataset.state ?? null);
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			if (res.skipped) return t.skip('bindInsert is not exported at this ref');
			assert.deepEqual(res, [null, 'on']);
		});
	});

	it('matches descendant selectors inside scope (kills M5)', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { createRuleWatcher } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);

				const scopeRoot = document.createElement('div');
				scopeRoot.className = 't-scoped';
				const child = document.createElement('div');
				child.className = 't-child';
				scopeRoot.appendChild(child);
				document.body.appendChild(scopeRoot);

				const sheet = createDynamicStyleSheet();
				const watcher = createRuleWatcher({
					values: ['rgb(1, 2, 3)'],
					properties: ['color'],
					scope: '.t-scoped',
				});
				const events = [];
				watcher.onInsert(m => events.push(m));

				sheet.insertRule('.t-scoped .t-child { color: rgb(1, 2, 3); }');

				return {
					resolved: watcher.resolveElement(child),
					events,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.resolved, 'rgb(1, 2, 3)');
			assert.deepEqual(res.events, [{ value: 'rgb(1, 2, 3)', selector: '.t-scoped .t-child' }]);
		});
	});

	it('constrains grouped scope lists without leaking unrelated selectors', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { createRuleWatcher } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);

				const scopeA = document.createElement('div');
				scopeA.className = 't-scope-a';
				const scopeB = document.createElement('div');
				scopeB.className = 't-scope-b';
				const insideB = document.createElement('div');
				insideB.className = 't-inside';
				scopeB.appendChild(insideB);
				const outside = document.createElement('div');
				outside.className = 't-outside';
				document.body.append(scopeA, scopeB, outside);

				const sheet = createDynamicStyleSheet();
				const watcher = createRuleWatcher({
					values: ['rgb(9, 8, 7)'],
					properties: ['color'],
					scope: '.t-scope-a, .t-scope-b',
				});
				const events = [];
				watcher.onInsert(m => events.push(m.selector));

				sheet.insertRule('.t-outside { color: rgb(9, 8, 7); }');
				sheet.insertRule('.t-inside { color: rgb(9, 8, 7); }');

				return {
					outside: watcher.resolveElement(outside),
					inside: watcher.resolveElement(insideB),
					events,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.outside, '');
			assert.equal(res.inside, 'rgb(9, 8, 7)');
			assert.deepEqual(res.events, ['.t-inside']);
		});
	});

	it('falls back to remaining lower-priority rule when a higher-priority duplicate rule is deleted', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { createRuleWatcher } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);
				const { sheet } = createDynamicStyleSheet();

				const watcher = createRuleWatcher({
					values: ['rgb(1, 1, 1)', 'rgb(2, 2, 2)'],
					properties: ['color'],
				});

				sheet.insertRule('.dup-target { color: rgb(2, 2, 2); }', 0);
				sheet.insertRule('.dup-target { color: rgb(1, 1, 1); }', 1);

				const el = document.createElement('div');
				el.className = 'dup-target';

				const beforeDelete = watcher.resolveElement(el);
				sheet.deleteRule(1);
				const afterDeleteHigher = watcher.resolveElement(el);
				sheet.deleteRule(0);
				const afterDeleteAll = watcher.resolveElement(el);

				return { beforeDelete, afterDeleteHigher, afterDeleteAll };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.beforeDelete, 'rgb(1, 1, 1)');
			assert.equal(res.afterDeleteHigher, 'rgb(2, 2, 2)');
			assert.equal(res.afterDeleteAll, '');
		});
	});
});
