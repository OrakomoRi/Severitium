import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from '../harness/browser.js';
import { resolveConfig } from '../harness/config.js';
import { startModuleServer } from '../harness/module-server.js';
import { compareSamples, summarize } from '../harness/stats.js';
import { selectScenarios } from './scenarios/index.js';

function padRight(text, width) {
	const str = String(text);
	return str.length >= width ? str : str + ' '.repeat(width - str.length);
}

function padLeft(text, width) {
	const str = String(text);
	return str.length >= width ? str : ' '.repeat(width - str.length) + str;
}

function fmtMs(value) {
	return `${value.toFixed(2)}ms`;
}

function fmtSignedPct(value) {
	const sign = value > 0 ? '+' : '';
	return `${sign}${value.toFixed(1)}%`;
}

function fmtPValue(p) {
	if (p < 0.0001) return '<0.0001';
	return p.toFixed(4);
}

function formatTable(headers, rows, rightAlignCols = new Set()) {
	const widths = headers.map((h, idx) => {
		let max = h.length;
		for (const row of rows) {
			const cell = String(row[idx] ?? '');
			if (cell.length > max) max = cell.length;
		}
		return max;
	});

	const formatRow = row => row
		.map((cell, idx) => (rightAlignCols.has(idx) ? padLeft(cell, widths[idx]) : padRight(cell, widths[idx])))
		.join('  ');

	const sep = widths.map(w => '-'.repeat(w)).join('  ');
	return [formatRow(headers), sep, ...rows.map(formatRow)].join('\n');
}

function checkEligibility(server, ref, requiredModules) {
	const missing = [];
	for (const modPath of requiredModules || []) {
		if (!server.hasModule(ref, modPath)) missing.push(modPath);
	}
	return missing;
}

async function runInFreshSandbox(browser, server, ref, probe, runnerFn) {
	const sandbox = await browser.newSandbox({
		url: server.sandboxUrl(ref),
		probe,
	});
	try {
		const res = await runnerFn({ sandbox, server, ref });
		const errors = sandbox.getErrors();
		if (errors.length > 0) {
			throw new Error(`Browser runtime error at "${ref}": ${errors.join('; ')}`);
		}
		return res;
	} finally {
		await sandbox.close();
	}
}

function buildHumanReport(report) {
	const lines = [];
	const { environment, refs, samples, warmup, results } = report;

	lines.push('Severitium Benchmark Report');
	lines.push(
		`Environment: ${environment.node} | ${environment.chromium} | ${environment.platform} (${environment.cpus} CPUs)`,
	);
	lines.push(
		`Config: refs=[${refs.map(r => r.label).join(', ')}], samples=${samples}, warmup=${warmup}`,
	);
	lines.push('');

	for (const item of results) {
		lines.push(`=== ${item.title} (${item.id}) ===`);
		lines.push(item.description);

		for (const skipped of item.skipped) {
			lines.push(`  [SKIP] ${skipped.refInfo.label}: missing ${skipped.missing.join(', ')}`);
		}

		if (item.entries.length === 0) {
			lines.push('');
			continue;
		}

		const headers = [
			'Ref',
			'Frame med',
			'IQR',
			'p95',
			'Script med',
			'Style+Lay',
			'Obs(peak/end)',
			'qSA',
		];
		const rows = item.entries.map(entry => {
			const probe = entry.probe?.probe;
			const obsSummary = probe
				? `${probe.peakActiveObservers}/${probe.activeObservers} (+${probe.observersCreated})`
				: '-';
			const qsaSummary = probe ? String(probe.querySelectorAllCalls) : '-';
			return [
				entry.refInfo.label,
				fmtMs(entry.metrics.frameMs.median),
				fmtMs(entry.metrics.frameMs.iqr),
				fmtMs(entry.metrics.frameMs.p95),
				fmtMs(entry.metrics.scriptMs.median),
				fmtMs(entry.metrics.styleLayoutMs.median),
				obsSummary,
				qsaSummary,
			];
		});
		lines.push(formatTable(headers, rows, new Set([1, 2, 3, 4, 5, 6, 7])));

		for (const entry of item.entries) {
			if (entry.memory) {
				lines.push(
					`  Memory [${entry.refInfo.label}]: retained=${entry.memory.maxRetained} (max), nodesDelta=${entry.memory.nodesDelta.median.toFixed(0)}, heapDelta=${entry.memory.heapDeltaKB.median.toFixed(1)}KB`,
				);
			}
		}

		if (item.comparisons.length > 0) {
			const baselineLabel = item.entries[0].refInfo.label;
			for (const cmp of item.comparisons) {
				const frame = cmp.frameMs;
				const script = cmp.scriptMs;
				lines.push(
					`  Compare vs ${baselineLabel} -> ${cmp.candidateLabel}: frame ${fmtSignedPct(frame.deltaPct)} (${frame.verdict}, MWU p=${fmtPValue(frame.mannWhitney.pValue)}, Welch p=${fmtPValue(frame.welch.pValue)}) | script ${fmtSignedPct(script.deltaPct)} (${script.verdict})`,
				);
			}
		}

		lines.push('');
	}

	return lines.join('\n');
}

/**
 * Execute synthetic DOM & CSS performance benchmarks across one or more refs.
 *
 * @param {string[]} [argv]
 */
export async function runBenchmarks(argv = process.argv.slice(2)) {
	const config = resolveConfig(argv);
	const scenarios = selectScenarios(config.scenario);
	const server = await startModuleServer({ repoRoot: config.repoRoot });
	const refInfos = config.refs.map(ref => server.sourceProvider.resolveRefInfo(ref));

	const browser = await launchBrowser({
		executablePath: config.browser,
		tmpDir: config.tmpDir,
		timeoutMs: config.timeout,
	});

	try {
		const version = await browser.getVersion();
		const environment = {
			node: process.version,
			chromium: version.product || 'Chromium',
			platform: `${process.platform} ${process.arch}`,
			cpus: os.cpus().length,
		};

		const results = [];

		for (const scenario of scenarios) {
			const eligible = [];
			const skipped = [];

			for (const info of refInfos) {
				const missing = checkEligibility(server, info.ref, scenario.requiredModules);
				if (missing.length > 0) {
					skipped.push({ refInfo: info, missing });
				} else {
					eligible.push(info);
				}
			}

			const probes = new Map();
			for (const info of eligible) {
				const probeResult = await runInFreshSandbox(
					browser,
					server,
					info.ref,
					true,
					scenario.runProbe,
				);
				probes.set(info.ref, probeResult);
			}

			for (let w = 0; w < config.warmup; w += 1) {
				for (const info of eligible) {
					await runInFreshSandbox(browser, server, info.ref, false, scenario.runSample);
				}
			}

			const buckets = new Map(eligible.map(info => [info.ref, []]));
			for (let s = 0; s < config.samples; s += 1) {
				const order = s % 2 === 0 ? eligible : [...eligible].reverse();
				for (const info of order) {
					const sample = await runInFreshSandbox(
						browser,
						server,
						info.ref,
						false,
						scenario.runSample,
					);
					buckets.get(info.ref).push(sample);
				}
			}

			const entries = eligible.map(info => {
				const rawSamples = buckets.get(info.ref);
				const hasMemory = rawSamples.some(item => typeof item.retainedCount === 'number');
				const memory = hasMemory
					? {
						maxRetained: Math.max(...rawSamples.map(item => item.retainedCount || 0)),
						nodesDelta: summarize(rawSamples.map(item => item.nodesDelta || 0)),
						heapDeltaKB: summarize(rawSamples.map(item => item.heapDeltaKB || 0)),
					}
					: null;

				return {
					refInfo: info,
					probe: probes.get(info.ref),
					metrics: {
						frameMs: summarize(rawSamples.map(item => item.frameMs)),
						scriptMs: summarize(rawSamples.map(item => item.scriptMs)),
						styleLayoutMs: summarize(rawSamples.map(item => item.styleLayoutMs)),
						taskMs: summarize(rawSamples.map(item => item.taskMs)),
					},
					memory,
					rawSamples,
				};
			});

			const comparisons = [];
			if (entries.length > 1) {
				const base = entries[0];
				for (let idx = 1; idx < entries.length; idx += 1) {
					const cand = entries[idx];
					comparisons.push({
						baselineLabel: base.refInfo.label,
						candidateLabel: cand.refInfo.label,
						frameMs: compareSamples(
							base.rawSamples.map(item => item.frameMs),
							cand.rawSamples.map(item => item.frameMs),
						),
						scriptMs: compareSamples(
							base.rawSamples.map(item => item.scriptMs),
							cand.rawSamples.map(item => item.scriptMs),
						),
					});
				}
			}

			results.push({
				id: scenario.id,
				title: scenario.title,
				description: scenario.description,
				skipped,
				entries: entries.map(({ rawSamples: _raw, ...rest }) => rest),
				comparisons,
			});
		}

		const report = {
			generatedAt: new Date().toISOString(),
			environment,
			refs: refInfos,
			samples: config.samples,
			warmup: config.warmup,
			results,
		};

		if (config.out) {
			const outPath = path.resolve(config.out);
			fs.mkdirSync(path.dirname(outPath), { recursive: true });
			fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
		}

		if (config.json) {
			process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
		} else {
			process.stdout.write(`${buildHumanReport(report)}\n`);
		}

		return report;
	} finally {
		await browser.close();
		await server.close();
	}
}

const isEntrypoint = process.argv[1]
	&& pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
	runBenchmarks().catch(err => {
		console.error(err);
		process.exit(1);
	});
}
