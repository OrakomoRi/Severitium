/**
 * Compute non-negative CDP Performance metric deltas (in milliseconds) between two snapshots.
 *
 * @param {Record<string, number>} before
 * @param {Record<string, number>} after
 */
export function computeMetricDeltas(before, after) {
	const scriptMs = Math.max(0, ((after.ScriptDuration || 0) - (before.ScriptDuration || 0)) * 1000);
	const recalcMs = Math.max(
		0,
		((after.RecalcStyleDuration || 0) - (before.RecalcStyleDuration || 0)) * 1000,
	);
	const layoutMs = Math.max(0, ((after.LayoutDuration || 0) - (before.LayoutDuration || 0)) * 1000);
	const taskMs = Math.max(0, ((after.TaskDuration || 0) - (before.TaskDuration || 0)) * 1000);

	return {
		scriptMs,
		styleLayoutMs: recalcMs + layoutMs,
		taskMs,
	};
}

/**
 * Create standard `runProbe` and `runSample` handlers for scenarios built around an
 * in-page `setup(urls)` + `measure(urls, setupResult)` workload split.
 *
 * @param {object} config
 * @param {function(object): Promise<object>} [config.setup]
 * @param {function(object, object): Promise<{ ok: boolean, frameMs: number, details?: string }>} config.measure
 */
export function createStandardRunner({ setup, measure }) {
	async function execute(ctx, probe) {
		const mutationUrl = ctx.server.moduleUrl(ctx.ref, 'src/libs/modules/MutationHandler/MutationHandler.js');
		const inlineUrl = ctx.server.moduleUrl(ctx.ref, 'src/libs/modules/InlineStyleRemover/InlineStyleRemover.js');
		const interceptorUrl = ctx.server.moduleUrl(ctx.ref, 'src/libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js');
		const inspectorUrl = ctx.server.moduleUrl(ctx.ref, 'src/libs/modules/StyleRuleInspector/StyleRuleInspector.js');
		const domUrl = ctx.server.runtimeUrl('dom.js');

		const urls = {
			mutationUrl,
			inlineUrl,
			interceptorUrl,
			inspectorUrl,
			domUrl,
		};

		let setupResult = null;
		if (setup) {
			setupResult = await ctx.sandbox.evaluate(setup, urls);
		}

		if (probe) {
			await ctx.sandbox.evaluate(() => {
				if (window.__probe) window.__probe.reset();
			});
		}

		const beforeMetrics = probe ? null : await ctx.sandbox.getMetrics();
		const runResult = await ctx.sandbox.evaluate(measure, urls, setupResult);
		const afterMetrics = probe ? null : await ctx.sandbox.getMetrics();

		if (!runResult || runResult.ok !== true) {
			throw new Error(`Scenario check failed at ref "${ctx.ref}": ${runResult?.details || 'unknown error'}`);
		}

		if (probe) {
			const probeSnapshot = await ctx.sandbox.evaluate(() => (
				window.__probe ? window.__probe.snapshot() : null
			));
			return {
				...runResult,
				probe: probeSnapshot,
			};
		}

		return {
			frameMs: runResult.frameMs,
			...computeMetricDeltas(beforeMetrics, afterMetrics),
			details: runResult.details || '',
		};
	}

	return {
		runProbe: ctx => execute(ctx, true),
		runSample: ctx => execute(ctx, false),
	};
}
