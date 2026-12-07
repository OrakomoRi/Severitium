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
});
