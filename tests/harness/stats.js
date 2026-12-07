/**
 * Compute linear-interpolated quantile on a pre-sorted ascending array.
 *
 * @param {number[]} sorted
 * @param {number} q - Quantile in [0, 1]
 * @returns {number}
 */
export function quantile(sorted, q) {
	if (sorted.length === 0) return 0;
	if (sorted.length === 1) return sorted[0];
	const pos = (sorted.length - 1) * q;
	const lower = Math.floor(pos);
	const upper = Math.ceil(pos);
	if (lower === upper) return sorted[lower];
	const weight = pos - lower;
	return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

/**
 * Summarize numeric benchmark samples with location and spread statistics.
 *
 * @param {number[]} samples
 */
export function summarize(samples) {
	if (!Array.isArray(samples) || samples.length === 0) {
		return {
			count: 0,
			min: 0,
			max: 0,
			mean: 0,
			median: 0,
			p95: 0,
			iqr: 0,
			mad: 0,
			stddev: 0,
		};
	}

	const sorted = [...samples].sort((a, b) => a - b);
	const n = sorted.length;
	let sum = 0;
	for (const x of sorted) sum += x;
	const mean = sum / n;

	const median = quantile(sorted, 0.5);
	const p25 = quantile(sorted, 0.25);
	const p75 = quantile(sorted, 0.75);
	const p95 = quantile(sorted, 0.95);
	const iqr = p75 - p25;

	const deviations = sorted.map(x => Math.abs(x - median)).sort((a, b) => a - b);
	const mad = quantile(deviations, 0.5);

	let sqDiffSum = 0;
	for (const x of sorted) {
		const d = x - mean;
		sqDiffSum += d * d;
	}
	const stddev = n > 1 ? Math.sqrt(sqDiffSum / (n - 1)) : 0;

	return {
		count: n,
		min: sorted[0],
		max: sorted[n - 1],
		mean,
		median,
		p95,
		iqr,
		mad,
		stddev,
	};
}

function logGamma(z) {
	const cof = [
		76.18009172947146,
		-86.50532032941677,
		24.01409824083091,
		-1.231739572450155,
		0.001208650973866179,
		-0.000005395239384953,
	];
	let x = z;
	let y = z;
	let tmp = x + 5.5;
	tmp -= (x + 0.5) * Math.log(tmp);
	let ser = 1.000000000190015;
	for (let j = 0; j < cof.length; j += 1) {
		y += 1;
		ser += cof[j] / y;
	}
	return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a, b, x) {
	const maxIter = 200;
	const eps = 3e-14;
	const fpMin = 1e-30;
	const qab = a + b;
	const qap = a + 1;
	const qam = a - 1;
	let c = 1;
	let d = 1 - (qab * x) / qap;
	if (Math.abs(d) < fpMin) d = fpMin;
	d = 1 / d;
	let h = d;

	for (let m = 1; m <= maxIter; m += 1) {
		const m2 = 2 * m;
		let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
		d = 1 + aa * d;
		if (Math.abs(d) < fpMin) d = fpMin;
		c = 1 + aa / c;
		if (Math.abs(c) < fpMin) c = fpMin;
		d = 1 / d;
		h *= d * c;

		aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
		d = 1 + aa * d;
		if (Math.abs(d) < fpMin) d = fpMin;
		c = 1 + aa / c;
		if (Math.abs(c) < fpMin) c = fpMin;
		d = 1 / d;
		const del = d * c;
		h *= del;
		if (Math.abs(del - 1) < eps) break;
	}
	return h;
}

function betai(a, b, x) {
	if (x <= 0) return 0;
	if (x >= 1) return 1;
	const bt = Math.exp(
		logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
	);
	if (x < (a + 1) / (a + b + 2)) {
		return (bt * betacf(a, b, x)) / a;
	}
	return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/**
 * Two-tailed Welch's unequal-variance t-test.
 *
 * @param {number[]} a
 * @param {number[]} b
 */
export function welchTTest(a, b) {
	if (a.length < 2 || b.length < 2) {
		return { t: 0, df: 0, pValue: 1, significant: false };
	}

	const n1 = a.length;
	const n2 = b.length;
	const s1 = summarize(a);
	const s2 = summarize(b);
	const v1 = (s1.stddev * s1.stddev) / n1;
	const v2 = (s2.stddev * s2.stddev) / n2;
	const denom = Math.sqrt(v1 + v2);

	if (denom === 0) {
		const equal = s1.mean === s2.mean;
		return {
			t: equal ? 0 : Math.sign(s2.mean - s1.mean) * Infinity,
			df: n1 + n2 - 2,
			pValue: equal ? 1 : 0,
			significant: !equal,
		};
	}

	const t = (s2.mean - s1.mean) / denom;
	const num = (v1 + v2) ** 2;
	const den = (v1 ** 2) / (n1 - 1) + (v2 ** 2) / (n2 - 1);
	const df = den > 0 ? num / den : n1 + n2 - 2;

	const x = df / (df + t * t);
	const pValue = Math.min(1, Math.max(0, betai(df / 2, 0.5, x)));

	return {
		t,
		df,
		pValue,
		significant: pValue < 0.05,
	};
}

function erfc(x) {
	const z = Math.abs(x);
	const t = 1 / (1 + 0.5 * z);
	const ans = t * Math.exp(
		-z * z
		- 1.26551223
		+ t * (1.00002368
		+ t * (0.37409196
		+ t * (0.09678418
		+ t * (-0.18628806
		+ t * (0.27886807
		+ t * (-1.13520398
		+ t * (1.48851587
		+ t * (-0.82215223
		+ t * 0.17087277)))))))),
	);
	return x >= 0 ? ans : 2 - ans;
}

/**
 * Two-tailed Mann-Whitney U test with average ranks and tie correction.
 *
 * @param {number[]} a
 * @param {number[]} b
 */
export function mannWhitneyU(a, b) {
	if (a.length === 0 || b.length === 0) {
		return { u: 0, z: 0, pValue: 1, significant: false };
	}

	const n1 = a.length;
	const n2 = b.length;
	const nTotal = n1 + n2;

	const combined = [];
	for (const value of a) combined.push({ value, group: 0 });
	for (const value of b) combined.push({ value, group: 1 });
	combined.sort((x, y) => x.value - y.value);

	let rankSumA = 0;
	let tieCorrection = 0;

	let i = 0;
	while (i < nTotal) {
		let j = i + 1;
		while (j < nTotal && combined[j].value === combined[i].value) j += 1;
		const count = j - i;
		const avgRank = (i + 1 + j) / 2;
		for (let k = i; k < j; k += 1) {
			if (combined[k].group === 0) rankSumA += avgRank;
		}
		if (count > 1) tieCorrection += count ** 3 - count;
		i = j;
	}

	const u1 = rankSumA - (n1 * (n1 + 1)) / 2;
	const u2 = n1 * n2 - u1;
	const u = Math.min(u1, u2);

	const meanU = (n1 * n2) / 2;
	const varianceFactor = nTotal > 1 ? (nTotal + 1) - tieCorrection / (nTotal * (nTotal - 1)) : 0;
	const sigma = Math.sqrt(Math.max(0, (n1 * n2 * varianceFactor) / 12));

	if (sigma === 0) {
		return { u, z: 0, pValue: 1, significant: false };
	}

	const z = (Math.abs(u - meanU) - 0.5) / sigma;
	const pValue = Math.min(1, Math.max(0, erfc(Math.max(0, z) / Math.SQRT2)));

	return {
		u,
		z,
		pValue,
		significant: pValue < 0.05,
	};
}

/**
 * Compare candidate samples against baseline samples (lower is faster).
 *
 * @param {number[]} baselineSamples
 * @param {number[]} candidateSamples
 */
export function compareSamples(baselineSamples, candidateSamples) {
	const baseline = summarize(baselineSamples);
	const candidate = summarize(candidateSamples);
	const delta = candidate.median - baseline.median;
	const deltaPct = baseline.median > 0 ? (delta / baseline.median) * 100 : 0;
	const ratio = baseline.median > 0 ? candidate.median / baseline.median : 1;

	const welch = welchTTest(baselineSamples, candidateSamples);
	const mannWhitney = mannWhitneyU(baselineSamples, candidateSamples);
	const statSig = mannWhitney.significant || welch.significant;

	let verdict = 'same';
	if (statSig && Math.abs(deltaPct) >= 3) {
		verdict = delta < 0 ? 'faster' : 'slower';
	}

	return {
		baseline,
		candidate,
		delta,
		deltaPct,
		ratio,
		welch,
		mannWhitney,
		verdict,
	};
}
