import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { request } from 'node:https';

const STABLE_SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const HEAD_TIMEOUT_MS = 3000;

export function compareStableSemver(a, b) {
	const pa = a.split('.').map(Number);
	const pb = b.split('.').map(Number);
	for (let i = 0; i < 3; i += 1) {
		if (pa[i] !== pb[i]) return pa[i] - pb[i];
	}
	return 0;
}

export function getLatestStable() {
	const data = JSON.parse(readFileSync(join(process.cwd(), 'stable.json'), 'utf-8'));
	const versions = data?.versions;
	if (!Array.isArray(versions) || versions.length === 0) {
		throw new Error('No versions found in stable.json');
	}

	const valid = versions.filter(
		(item) => item && typeof item.version === 'string' && STABLE_SEMVER_RE.test(item.version)
	);
	if (valid.length === 0) {
		throw new Error('No valid stable semver entries in stable.json');
	}

	valid.sort((a, b) => compareStableSemver(b.version, a.version));
	return valid[0];
}

export function checkUrlExists(url, timeoutMs = HEAD_TIMEOUT_MS) {
	return new Promise((resolve) => {
		let settled = false;
		const finish = (ok) => {
			if (settled) return;
			settled = true;
			resolve(ok);
		};

		const req = request(url, { method: 'HEAD' }, (res) => {
			res.resume();
			const status = res.statusCode ?? 0;
			finish(status >= 200 && status < 400);
		});

		req.setTimeout(timeoutMs, () => {
			req.destroy();
			finish(false);
		});

		req.on('error', () => finish(false));
		req.end();
	});
}

export async function resolveFirstReachable(candidates) {
	for (const url of candidates) {
		if (await checkUrlExists(url)) {
			return url;
		}
	}
	return null;
}
