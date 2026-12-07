import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { setupSuite } from './helpers.js';

const MODULE_PATH = 'src/libs/modules/InlineStyleRemover/InlineStyleRemover.js';
const suite = setupSuite();

describe('InlineStyleRemover — behavioral contracts', () => {
	it('removes inline style once with singleClearAllInlineStyle', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const hasStyle = await sandbox.evaluate(async mUrl => {
				const { singleClearAllInlineStyle } = await import(mUrl);
				const el = document.createElement('div');
				el.setAttribute('style', 'color: red; margin-top: 10px;');
				singleClearAllInlineStyle(el);
				return el.hasAttribute('style');
			}, moduleUrl);

			assert.equal(hasStyle, false);
		});
	});

	it('strips targeted inline properties continuously while preserving unrelated ones', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { continuousClearInlineStyle } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				const existing = document.createElement('span');
				existing.className = 't-qty';
				existing.setAttribute('style', 'color: red; margin-top: 8px; opacity: 0.75;');
				document.body.appendChild(existing);

				continuousClearInlineStyle('.t-qty', ['color', 'margin-top']);
				await flushMutationFrame();

				const existingAfterInit = {
					color: existing.style.color,
					marginTop: existing.style.marginTop,
					opacity: existing.style.opacity,
				};

				const dynamicOnly = document.createElement('span');
				dynamicOnly.className = 't-qty';
				dynamicOnly.setAttribute('style', 'color: green; margin-top: 4px;');
				document.body.appendChild(dynamicOnly);
				await flushMutationFrame();

				const hadEmptyAttr = dynamicOnly.hasAttribute('style');

				existing.style.color = 'blue';
				existing.style.marginTop = '12px';
				await flushMutationFrame();

				return {
					existingAfterInit,
					hadEmptyAttr,
					existingAfterReapply: {
						color: existing.style.color,
						marginTop: existing.style.marginTop,
						opacity: existing.style.opacity,
					},
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res.existingAfterInit, { color: '', marginTop: '', opacity: '0.75' });
			assert.equal(res.hadEmptyAttr, false);
			assert.deepEqual(res.existingAfterReapply, { color: '', marginTop: '', opacity: '0.75' });
		});
	});

	it('strips full style attribute on appearance and subsequent re-application', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { continuousClearAllInlineStyle } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				continuousClearAllInlineStyle('.t-strip-all');

				const el = document.createElement('div');
				el.className = 't-strip-all';
				el.setAttribute('style', 'background: red; padding: 10px;');
				document.body.appendChild(el);
				await flushMutationFrame();
				const afterAppear = el.hasAttribute('style');

				el.setAttribute('style', 'color: yellow;');
				await flushMutationFrame();
				const afterReapply = el.hasAttribute('style');

				return { afterAppear, afterReapply };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.afterAppear, false);
			assert.equal(res.afterReapply, false);
		});
	});
});

describe('InlineStyleRemover — resource & cleanup invariants', () => {
	it('disconnects style observers and releases detached elements for GC', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const observerStats = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { continuousClearInlineStyle } = await import(mUrl);
				const { createCardGrid, flushMutationFrame } = await import(dUrl);

				continuousClearInlineStyle('.t-qty', ['color', 'margin-top']);
				const baselineActive = window.__probe.snapshot().activeObservers;
				window.__probe.reset();

				const grid = createCardGrid(40);
				document.body.appendChild(grid);
				await flushMutationFrame();

				window.__weakRefs = [...grid.querySelectorAll('.t-qty')].map(el => new WeakRef(el));
				const mountedActive = window.__probe.snapshot().activeObservers;

				grid.remove();
				await flushMutationFrame();
				const unmountedStats = window.__probe.snapshot();

				return { baselineActive, mountedActive, unmountedStats };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.ok(observerStats.mountedActive >= observerStats.baselineActive + 40);
			assert.equal(observerStats.unmountedStats.activeObservers, observerStats.baselineActive);

			await sandbox.collectGarbage(3);
			const retainedCount = await sandbox.evaluate(() => {
				let alive = 0;
				for (const ref of window.__weakRefs) {
					if (ref.deref() !== undefined) alive += 1;
				}
				return alive;
			});

			assert.equal(retainedCount, 0);
		});
	});
});
