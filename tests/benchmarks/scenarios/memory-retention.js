import { computeMetricDeltas } from './_measure.js';

async function setupAndCycle(ctx, probe) {
	const mutationUrl = ctx.server.moduleUrl(ctx.ref, 'src/libs/modules/MutationHandler/MutationHandler.js');
	const inlineUrl = ctx.server.moduleUrl(ctx.ref, 'src/libs/modules/InlineStyleRemover/InlineStyleRemover.js');
	const domUrl = ctx.server.runtimeUrl('dom.js');

	await ctx.sandbox.evaluate(async (mUrl, iUrl, dUrl) => {
		const { watchElement } = await import(mUrl);
		const { continuousClearInlineStyle } = await import(iUrl);
		const { flushMutationFrame } = await import(dUrl);

		watchElement('.t-card', el => {
			el.dataset.memCard = '1';
		});
		watchElement('.t-badge', el => {
			el.dataset.memBadge = '1';
		});
		watchElement('.t-body', el => {
			el.dataset.memBody = '1';
		}, { attributeFilter: [] });
		continuousClearInlineStyle('.t-qty', ['color', 'margin-top']);
		await flushMutationFrame();
	}, mutationUrl, inlineUrl, domUrl);

	await ctx.sandbox.collectGarbage(2);
	if (probe) {
		await ctx.sandbox.evaluate(() => window.__probe?.reset());
	}

	const baselineMetrics = await ctx.sandbox.getMetrics();
	const cycleRes = await ctx.sandbox.evaluate(async dUrl => {
		const { createCardGrid, flushMutationFrame } = await import(dUrl);
		const refs = [];
		const t0 = performance.now();

		for (let cycle = 0; cycle < 20; cycle += 1) {
			const grid = createCardGrid(250);
			document.body.appendChild(grid);
			await flushMutationFrame();

			for (const el of grid.querySelectorAll('.t-card, .t-qty')) {
				refs.push(new WeakRef(el));
			}

			grid.remove();
			await flushMutationFrame();
		}

		const frameMs = performance.now() - t0;
		window.__memRefs = refs;
		return {
			frameMs,
			trackedRefs: refs.length,
		};
	}, domUrl);

	await ctx.sandbox.collectGarbage(3);
	const afterMetrics = await ctx.sandbox.getMetrics();

	const retainedCount = await ctx.sandbox.evaluate(() => {
		let alive = 0;
		for (const ref of window.__memRefs) {
			if (ref.deref() !== undefined) alive += 1;
		}
		return alive;
	});

	const nodesDelta = (afterMetrics.Nodes || 0) - (baselineMetrics.Nodes || 0);
	const heapDeltaKB = ((afterMetrics.JSHeapUsedSize || 0) - (baselineMetrics.JSHeapUsedSize || 0)) / 1024;
	const ok = retainedCount === 0 && cycleRes.trackedRefs === 10000;

	if (!ok) {
		throw new Error(`Memory retention check failed at ref "${ctx.ref}": retainedCount=${retainedCount}`);
	}

	if (probe) {
		const probeSnapshot = await ctx.sandbox.evaluate(() => (
			window.__probe ? window.__probe.snapshot() : null
		));
		return {
			ok,
			frameMs: cycleRes.frameMs,
			retainedCount,
			nodesDelta,
			heapDeltaKB,
			details: `tracked=${cycleRes.trackedRefs}, retained=${retainedCount}, nodesDelta=${nodesDelta}`,
			probe: probeSnapshot,
		};
	}

	return {
		frameMs: cycleRes.frameMs,
		...computeMetricDeltas(baselineMetrics, afterMetrics),
		retainedCount,
		nodesDelta,
		heapDeltaKB,
		details: `retained=${retainedCount}, nodesDelta=${nodesDelta}`,
	};
}

export const memoryRetentionScenario = {
	id: 'memory-retention',
	title: 'Memory & GC (20 x 250 cards)',
	description: 'Mount and unmount 250 cards 20 times, force V8/Oilpan GC, and verify zero retained DOM nodes.',
	requiredModules: [
		'src/libs/modules/MutationHandler/MutationHandler.js',
		'src/libs/modules/InlineStyleRemover/InlineStyleRemover.js',
	],
	runProbe: ctx => setupAndCycle(ctx, true),
	runSample: ctx => setupAndCycle(ctx, false),
};
