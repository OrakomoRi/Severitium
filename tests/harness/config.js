import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

/**
 * Parse CLI arguments in `--key=value` and boolean `--flag` form.
 *
 * @param {string[]} [argv]
 * @returns {{ flags: Record<string, string | boolean>, positionals: string[] }}
 */
export function parseCliArgs(argv = process.argv.slice(2)) {
	const flags = {};
	const positionals = [];

	for (const arg of argv) {
		if (arg === '--') continue;
		if (!arg.startsWith('--')) {
			positionals.push(arg);
			continue;
		}

		const body = arg.slice(2);
		const eqIndex = body.indexOf('=');
		if (eqIndex === -1) {
			flags[body] = true;
		} else {
			const key = body.slice(0, eqIndex);
			const value = body.slice(eqIndex + 1);
			flags[key] = value;
		}
	}

	return { flags, positionals };
}

function parsePositiveInt(raw, fallback, label) {
	if (raw === undefined || raw === null || raw === '') return fallback;
	const parsed = Number(raw);
	if (!Number.isInteger(parsed) || parsed <= 0) {
		throw new RangeError(`Expected positive integer for ${label}, got: ${raw}`);
	}
	return parsed;
}

function parseNonNegativeInt(raw, fallback, label) {
	if (raw === undefined || raw === null || raw === '') return fallback;
	const parsed = Number(raw);
	if (!Number.isInteger(parsed) || parsed < 0) {
		throw new RangeError(`Expected non-negative integer for ${label}, got: ${raw}`);
	}
	return parsed;
}

function parseCsvList(raw) {
	if (!raw || typeof raw !== 'string') return null;
	const items = raw
		.split(',')
		.map(item => item.trim())
		.filter(Boolean);
	return items.length > 0 ? items : null;
}

/**
 * Resolve normalized suite configuration from CLI arguments and environment variables.
 *
 * @param {string[]} [argv]
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{
 *   repoRoot: string,
 *   ref: string,
 *   refs: string[],
 *   browser: string | null,
 *   tmpDir: string,
 *   samples: number,
 *   warmup: number,
 *   scenario: string[] | null,
 *   filter: string | null,
 *   timeout: number,
 *   json: boolean,
 *   out: string | null,
 *   help: boolean,
 *   positionals: string[],
 * }}
 */
export function resolveConfig(argv = process.argv.slice(2), env = process.env) {
	const { flags, positionals } = parseCliArgs(argv);

	const refRaw = typeof flags.ref === 'string'
		? flags.ref
		: (env.SEVERITIUM_TEST_REF || 'worktree');
	const ref = refRaw.trim() || 'worktree';

	const refsRaw = typeof flags.refs === 'string'
		? flags.refs
		: (env.SEVERITIUM_TEST_REFS || '');
	const refs = parseCsvList(refsRaw) || [ref];

	const browser = typeof flags.browser === 'string'
		? flags.browser
		: (env.SEVERITIUM_TEST_BROWSER || env.CHROME_PATH || null);

	const tmpRaw = typeof flags['tmp-dir'] === 'string'
		? flags['tmp-dir']
		: (env.SEVERITIUM_TEST_TMPDIR || os.tmpdir());
	const tmpDir = path.resolve(tmpRaw);

	const samples = parsePositiveInt(
		typeof flags.samples === 'string' ? flags.samples : env.SEVERITIUM_BENCH_SAMPLES,
		9,
		'samples',
	);
	const warmup = parseNonNegativeInt(
		typeof flags.warmup === 'string' ? flags.warmup : env.SEVERITIUM_BENCH_WARMUP,
		2,
		'warmup',
	);

	const scenarioRaw = typeof flags.scenario === 'string'
		? flags.scenario
		: (env.SEVERITIUM_BENCH_SCENARIO || '');
	const scenario = parseCsvList(scenarioRaw);

	const filter = typeof flags.filter === 'string'
		? flags.filter
		: (env.SEVERITIUM_TEST_FILTER || null);

	const timeout = parsePositiveInt(
		typeof flags.timeout === 'string' ? flags.timeout : env.SEVERITIUM_TEST_TIMEOUT,
		30000,
		'timeout',
	);

	const json = flags.json === true || flags.json === 'true';
	const out = typeof flags.out === 'string' && flags.out.trim() ? flags.out.trim() : null;
	const help = flags.help === true || flags.h === true;

	return {
		repoRoot: REPO_ROOT,
		ref,
		refs,
		browser,
		tmpDir,
		samples,
		warmup,
		scenario,
		filter,
		timeout,
		json,
		out,
		help,
		positionals,
	};
}
