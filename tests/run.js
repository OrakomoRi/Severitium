import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBenchmarks } from './benchmarks/runner.js';
import { resolveConfig } from './harness/config.js';

const TESTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const CONTRACTS_DIR = path.join(TESTS_DIR, 'contracts');

const HELP_TEXT = `Usage: node tests/run.js <command> [options]

Commands:
  contracts   Run Layer 1 behavioral contracts and resource invariants (default)
  bench       Run Layer 2 synthetic performance and memory benchmarks
  all         Run contracts followed by benchmarks

Options:
  --ref=<git-ref|worktree>       Target revision for contracts (default: worktree)
  --refs=<refA,refB,...>         Comma-separated revisions for benchmark comparison
  --filter=<pattern>             Filter contract test names (--test-name-pattern)
  --scenario=<id1,id2,...>       Filter benchmark scenarios by id
  --samples=<n>                  Measured samples per scenario (default: 9)
  --warmup=<n>                   Warmup iterations per scenario (default: 2)
  --browser=<path>               Explicit Chromium/Chrome/Edge executable path
  --tmp-dir=<path>               Directory for temporary browser profiles
  --timeout=<ms>                 Per-step timeout in milliseconds (default: 30000)
  --json                         Print benchmark report as JSON
  --out=<file>                   Write JSON benchmark report to a file
  --help                         Show this help message

Examples:
  npm test
  npm test -- --ref=HEAD~1
  npm run test:bench -- --refs=HEAD~1,worktree --samples=9 --warmup=2
`;

function listContractFiles() {
	return fs.readdirSync(CONTRACTS_DIR)
		.filter(name => name.endsWith('.test.js'))
		.sort()
		.map(name => path.join(CONTRACTS_DIR, name));
}

function runContracts(argv) {
	const config = resolveConfig(argv);
	const testFiles = listContractFiles();
	if (testFiles.length === 0) {
		console.error('No contract test files found.');
		return 1;
	}

	const env = {
		...process.env,
		SEVERITIUM_TEST_REF: config.ref,
		SEVERITIUM_TEST_TMPDIR: config.tmpDir,
		SEVERITIUM_TEST_TIMEOUT: String(config.timeout),
	};
	if (config.browser) env.SEVERITIUM_TEST_BROWSER = config.browser;

	const nodeArgs = ['--test'];
	if (config.filter) {
		nodeArgs.push('--test-name-pattern', config.filter);
	}
	nodeArgs.push(...testFiles);

	const res = spawnSync(process.execPath, nodeArgs, {
		cwd: config.repoRoot,
		env,
		stdio: 'inherit',
		windowsHide: true,
	});

	return typeof res.status === 'number' ? res.status : 1;
}

async function main() {
	const rawArgs = process.argv.slice(2);
	let mode = 'contracts';
	let subArgs = rawArgs;

	if (rawArgs.length > 0 && !rawArgs[0].startsWith('-')) {
		mode = rawArgs[0];
		subArgs = rawArgs.slice(1);
	}

	const config = resolveConfig(subArgs);
	if (config.help || mode === 'help') {
		process.stdout.write(HELP_TEXT);
		return;
	}

	if (mode === 'contracts') {
		const code = runContracts(subArgs);
		process.exitCode = code;
		return;
	}

	if (mode === 'bench') {
		await runBenchmarks(subArgs);
		return;
	}

	if (mode === 'all') {
		const code = runContracts(subArgs);
		if (code !== 0) {
			process.exitCode = code;
			return;
		}
		await runBenchmarks(subArgs);
		return;
	}

	console.error(`Unknown command "${mode}". Run "node tests/run.js --help" for usage.`);
	process.exitCode = 1;
}

main().catch(err => {
	console.error(err);
	process.exit(1);
});
