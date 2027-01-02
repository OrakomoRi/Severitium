import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './config.js';

function normalizeRef(ref) {
	if (!ref || ref === 'worktree' || ref === 'working') return 'worktree';
	const trimmed = String(ref).trim();
	if (!trimmed) return 'worktree';
	if (trimmed.startsWith('-')) {
		throw new Error(`Invalid git ref: "${trimmed}"`);
	}
	return trimmed;
}

function normalizeRelPath(relPath) {
	if (typeof relPath !== 'string' || relPath.includes('\0')) {
		throw new Error('Invalid relative path');
	}
	const posix = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
	if (!posix || posix.startsWith('/') || /^[a-zA-Z]:/.test(posix)) {
		throw new Error(`Expected repository-relative path, got: "${relPath}"`);
	}
	const parts = posix.split('/');
	if (parts.some(part => part === '..' || part === '')) {
		throw new Error(`Unsafe relative path: "${relPath}"`);
	}
	return posix;
}

/**
 * Create a source reader supporting both the current working tree and historical git refs
 * without creating temporary checkouts.
 *
 * @param {string} [repoRoot]
 */
export function createSourceProvider(repoRoot = REPO_ROOT) {
	const resolvedRoot = path.resolve(repoRoot);
	const refInfoCache = new Map();
	const existsCache = new Map();
	const fileCache = new Map();

	function resolveRefInfo(rawRef) {
		const ref = normalizeRef(rawRef);
		if (ref === 'worktree') {
			return {
				ref: 'worktree',
				label: 'worktree',
				sha: null,
				subject: null,
			};
		}

		if (refInfoCache.has(ref)) return refInfoCache.get(ref);

		let fullSha;
		try {
			fullSha = execFileSync(
				'git',
				['rev-parse', '--verify', '--quiet', `${ref}^{commit}`],
				{ cwd: resolvedRoot, encoding: 'utf8', windowsHide: true },
			).trim();
		} catch {
			throw new Error(`Unable to resolve git commit for ref "${ref}"`);
		}

		const meta = execFileSync(
			'git',
			['log', '-1', '--format=%h%n%s', fullSha],
			{ cwd: resolvedRoot, encoding: 'utf8', windowsHide: true },
		);
		const [shortSha = fullSha.slice(0, 7), subject = ''] = meta.trimEnd().split('\n');
		const info = {
			ref,
			label: `${ref} (${shortSha})`,
			sha: shortSha,
			fullSha,
			subject,
		};
		refInfoCache.set(ref, info);
		return info;
	}

	function hasExactFile(ref, posixPath) {
		if (ref === 'worktree') {
			const absPath = path.resolve(resolvedRoot, posixPath);
			if (!absPath.startsWith(resolvedRoot + path.sep)) {
				throw new Error(`Path escapes repository root: "${posixPath}"`);
			}
			try {
				return fs.statSync(absPath).isFile();
			} catch {
				return false;
			}
		}

		const info = resolveRefInfo(ref);
		const key = `${info.fullSha}:${posixPath}`;
		if (existsCache.has(key)) return existsCache.get(key);

		let present = false;
		try {
			execFileSync(
				'git',
				['cat-file', '-e', `${info.fullSha}:${posixPath}`],
				{ cwd: resolvedRoot, stdio: 'ignore', windowsHide: true },
			);
			present = true;
		} catch {
			present = false;
		}
		existsCache.set(key, present);
		return present;
	}

	function resolveSourcePath(rawRef, relPath) {
		const ref = normalizeRef(rawRef);
		const posixPath = normalizeRelPath(relPath);
		if (hasExactFile(ref, posixPath)) {
			return { ref, path: posixPath, isTypeScript: posixPath.endsWith('.ts') };
		}
		if (posixPath.endsWith('.js')) {
			const tsPath = `${posixPath.slice(0, -3)}.ts`;
			if (hasExactFile(ref, tsPath)) {
				return { ref, path: tsPath, isTypeScript: true };
			}
		}
		return null;
	}

	function hasFile(rawRef, relPath) {
		return resolveSourcePath(rawRef, relPath) !== null;
	}

	function readFile(rawRef, relPath) {
		const resolved = resolveSourcePath(rawRef, relPath);
		if (!resolved) {
			throw new Error(`File not found at ${normalizeRef(rawRef)}: "${relPath}"`);
		}
		const { ref, path: posixPath } = resolved;

		if (ref === 'worktree') {
			const absPath = path.resolve(resolvedRoot, posixPath);
			if (!absPath.startsWith(resolvedRoot + path.sep)) {
				throw new Error(`Path escapes repository root: "${relPath}"`);
			}
			return fs.readFileSync(absPath);
		}

		const info = resolveRefInfo(ref);
		const key = `${info.fullSha}:${posixPath}`;
		if (fileCache.has(key)) return fileCache.get(key);

		const content = execFileSync(
			'git',
			['show', `${info.fullSha}:${posixPath}`],
			{
				cwd: resolvedRoot,
				maxBuffer: 16 * 1024 * 1024,
				windowsHide: true,
			},
		);
		fileCache.set(key, content);
		return content;
	}

	return {
		repoRoot: resolvedRoot,
		normalizeRef,
		resolveRefInfo,
		resolveSourcePath,
		hasFile,
		readFile,
	};
}
