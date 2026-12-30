#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const STABLE_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const KEEP_FILES = new Set([
	'loader.min.js',
	'loader-v2.min.js',
	'script.release.min.js',
	'style.release.min.css',
	'icons.release.min.css',
	'variables.json',
	'update-toast.min.js',
	'ImageModules.json',
]);

const worktreeDir = path.resolve(process.argv[2] || '.');
const keepPrerelease = Number(process.env.KEEP_PRERELEASE ?? '5');
const dryRun = process.argv.includes('--dry-run');

if (!Number.isInteger(keepPrerelease) || keepPrerelease < 0) {
	console.error(`Invalid KEEP_PRERELEASE: ${process.env.KEEP_PRERELEASE}`);
	process.exit(1);
}

function parseVersionKey(v) {
	const m = v.match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(.+?))?(?:\+(.+))?$/);
	if (!m) return null;
	const major = Number(m[1]);
	const minor = Number(m[2]);
	const patch = Number(m[3]);
	const pre = m[4] || '';
	const build = m[5] || '';
	const buildNumMatch = build.match(/(\d+)$/);
	const preNumMatch = pre.match(/(\d+)$/);
	return {
		raw: v,
		isStable: STABLE_RE.test(v),
		major,
		minor,
		patch,
		hasPre: pre.length > 0,
		preNum: preNumMatch ? Number(preNumMatch[1]) : 0,
		buildNum: buildNumMatch ? Number(buildNumMatch[1]) : 0,
	};
}

function compareDesc(a, b) {
	if (a.major !== b.major) return b.major - a.major;
	if (a.minor !== b.minor) return b.minor - a.minor;
	if (a.patch !== b.patch) return b.patch - a.patch;
	if (a.hasPre !== b.hasPre) return a.hasPre ? 1 : -1;
	if (a.buildNum !== b.buildNum) return b.buildNum - a.buildNum;
	if (a.preNum !== b.preNum) return b.preNum - a.preNum;
	return a.raw < b.raw ? 1 : a.raw > b.raw ? -1 : 0;
}

const versionsRoot = path.join(worktreeDir, 'versions');
if (!fs.existsSync(versionsRoot)) {
	console.log('[prune-builds] No versions/ directory found, skipping.');
	process.exit(0);
}

const entries = [];
for (const baseDir of fs.readdirSync(versionsRoot, { withFileTypes: true })) {
	if (!baseDir.isDirectory()) continue;
	const basePath = path.join(versionsRoot, baseDir.name);
	for (const verDir of fs.readdirSync(basePath, { withFileTypes: true })) {
		if (!verDir.isDirectory()) continue;
		const parsed = parseVersionKey(verDir.name);
		if (!parsed) continue;
		entries.push({ ...parsed, basePath, fullPath: path.join(basePath, verDir.name) });
	}
}

const stable = entries.filter((e) => e.isStable);
const prerelease = entries.filter((e) => !e.isStable).sort(compareDesc);
const keepSet = new Set([
	...stable.map((e) => e.fullPath),
	...prerelease.slice(0, keepPrerelease).map((e) => e.fullPath),
]);

let removedDirs = 0;
let removedFiles = 0;
let freedBytes = 0;

function dirSize(dir) {
	let total = 0;
	for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, d.name);
		if (d.isDirectory()) total += dirSize(p);
		else if (d.isFile()) total += fs.statSync(p).size;
	}
	return total;
}

for (const entry of entries) {
	if (!keepSet.has(entry.fullPath)) {
		const sz = dirSize(entry.fullPath);
		freedBytes += sz;
		removedDirs += 1;
		if (!dryRun) {
			fs.rmSync(entry.fullPath, { recursive: true, force: true });
		}
		continue;
	}

	// Remove unused artifacts (icons.release.css, variables.css, variables.min.css) inside kept versions
	for (const f of fs.readdirSync(entry.fullPath, { withFileTypes: true })) {
		if (!f.isFile()) continue;
		if (!KEEP_FILES.has(f.name)) {
			const fp = path.join(entry.fullPath, f.name);
			freedBytes += fs.statSync(fp).size;
			removedFiles += 1;
			if (!dryRun) {
				fs.rmSync(fp, { force: true });
			}
		}
	}
}

// Remove empty version family folders (e.g. versions/1.6.0/)
for (const baseDir of fs.readdirSync(versionsRoot, { withFileTypes: true })) {
	if (!baseDir.isDirectory()) continue;
	const basePath = path.join(versionsRoot, baseDir.name);
	if (fs.readdirSync(basePath).length === 0) {
		if (!dryRun) fs.rmdirSync(basePath);
	}
}

// Deduplicate versions.json by version (keep latest entry)
const versionsJsonPath = path.join(worktreeDir, 'versions.json');
if (fs.existsSync(versionsJsonPath)) {
	const data = JSON.parse(fs.readFileSync(versionsJsonPath, 'utf8'));
	if (Array.isArray(data?.versions)) {
		const seen = new Set();
		const dedupedReversed = [];
		for (let i = data.versions.length - 1; i >= 0; i -= 1) {
			const item = data.versions[i];
			if (!item?.version || seen.has(item.version)) continue;
			seen.add(item.version);
			dedupedReversed.push(item);
		}
		data.versions = dedupedReversed.reverse();
		if (!dryRun) {
			fs.writeFileSync(versionsJsonPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
		}
	}
}

console.log(
	`[prune-builds] ${dryRun ? '(DRY RUN) ' : ''}kept=${stable.length} stable + ${Math.min(prerelease.length, keepPrerelease)} prerelease; ` +
	`removedDirs=${removedDirs}, removedFiles=${removedFiles}, freed=${(freedBytes / 1024 / 1024).toFixed(2)} MiB`
);
