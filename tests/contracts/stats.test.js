import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compareSamples, mannWhitneyU, quantile, summarize, welchTTest } from '../harness/stats.js';

describe('stats helpers', () => {
	it('computes summary statistics and quantiles accurately', () => {
		const summary = summarize([10, 20, 30, 40, 50]);
		assert.equal(summary.count, 5);
		assert.equal(summary.min, 10);
		assert.equal(summary.max, 50);
		assert.equal(summary.mean, 30);
		assert.equal(summary.median, 30);
		assert.equal(summary.iqr, 20);
		assert.equal(summary.mad, 10);
		assert.ok(Math.abs(summary.stddev - Math.sqrt(250)) < 1e-10);
		assert.equal(quantile([], 0.5), 0);
		assert.equal(quantile([42], 0.95), 42);
	});

	it('handles empty samples cleanly', () => {
		const summary = summarize([]);
		assert.equal(summary.count, 0);
		assert.equal(summary.mean, 0);
		assert.equal(summary.median, 0);
	});

	it('detects statistically indistinguishable samples as same', () => {
		const a = [10.1, 10.4, 9.8, 10.2, 10.0, 9.9, 10.3];
		const b = [10.0, 10.3, 9.9, 10.1, 10.2, 9.8, 10.4];
		const comparison = compareSamples(a, b);
		assert.equal(comparison.verdict, 'same');
		assert.ok(comparison.welch.pValue > 0.5);
		assert.ok(comparison.mannWhitney.pValue > 0.5);
	});

	it('detects clear speedup and clear regression across non-overlapping samples', () => {
		const slow = [50, 52, 49, 51, 53, 48, 50, 51];
		const fast = [10, 11, 9.5, 10.5, 10.2, 9.8, 10.1, 10.3];

		const faster = compareSamples(slow, fast);
		assert.equal(faster.verdict, 'faster');
		assert.ok(faster.delta < 0);
		assert.ok(faster.deltaPct < -70);
		assert.ok(faster.welch.significant);
		assert.ok(faster.mannWhitney.significant);

		const slower = compareSamples(fast, slow);
		assert.equal(slower.verdict, 'slower');
		assert.ok(slower.delta > 0);
		assert.ok(slower.ratio > 4);
	});

	it('handles heavy ties and small samples gracefully in significance tests', () => {
		const tiedA = [5, 5, 5, 5, 5, 5];
		const tiedB = [5, 5, 5, 5, 5, 5];
		assert.equal(mannWhitneyU(tiedA, tiedB).pValue, 1);
		assert.equal(welchTTest(tiedA, tiedB).pValue, 1);
		assert.equal(welchTTest([1], [2]).significant, false);
		assert.equal(mannWhitneyU([], [1]).pValue, 1);
	});
});
