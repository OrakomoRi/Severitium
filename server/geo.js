import fs from 'node:fs';
import { isPrivateOrLocalIp, normalizeIp } from './validators.js';

const LRU_MAX_ENTRIES = 2000;
const LRU_TTL_MS = 24 * 60 * 60 * 1000;
const LOOKUP_TIMEOUT_MS = 3000;
const ISO2_RE = /^[A-Z]{2}$/;

/** @type {Map<string, { country: string, expiresAt: number }>} */
const cache = new Map();

let mmdbReader = null;
let mmdbTried = false;

async function loadMmdbIfConfigured() {
	if (mmdbTried) return mmdbReader;
	mmdbTried = true;

	const mmdbPath = process.env.GEOIP_MMDB_PATH;
	if (!mmdbPath || !fs.existsSync(mmdbPath)) return null;

	try {
		const maxmind = await import('maxmind');
		mmdbReader = await maxmind.open(mmdbPath);
		console.log('[Geo] Loaded local MMDB database');
		return mmdbReader;
	} catch (err) {
		console.warn('[Geo] Failed to load MMDB, falling back to HTTPS:', err.message);
		return null;
	}
}

function lruGet(ip) {
	const entry = cache.get(ip);
	if (!entry) return undefined;
	if (Date.now() > entry.expiresAt) {
		cache.delete(ip);
		return undefined;
	}
	cache.delete(ip);
	cache.set(ip, entry);
	return entry.country;
}

function lruSet(ip, country) {
	// Never cache errors or null lookups
	if (!country || !ISO2_RE.test(country)) return;
	if (cache.has(ip)) cache.delete(ip);
	while (cache.size >= LRU_MAX_ENTRIES) {
		const oldestKey = cache.keys().next().value;
		if (oldestKey === undefined) break;
		cache.delete(oldestKey);
	}
	cache.set(ip, { country, expiresAt: Date.now() + LRU_TTL_MS });
}

export function getGeoMode() {
	if (mmdbReader) return 'mmdb';
	return process.env.GEO_HTTPS_PROVIDER === 'ipinfo' ? 'https-ipinfo' : 'https-countryis-ipwhois';
}

async function fetchIso2(url, extract) {
	try {
		const res = await fetch(url, { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) });
		if (!res.ok) return null;
		const code = await extract(res);
		return code && ISO2_RE.test(code) ? code : null;
	} catch {
		return null;
	}
}

export async function getCountry(rawIp) {
	const ip = normalizeIp(rawIp);
	if (!ip || isPrivateOrLocalIp(ip)) return null;

	const cached = lruGet(ip);
	if (cached) return cached;

	const reader = await loadMmdbIfConfigured();
	if (reader) {
		try {
			const res = reader.get(ip);
			const code = res?.country?.iso_code?.toUpperCase() || null;
			if (code && ISO2_RE.test(code)) {
				lruSet(ip, code);
				return code;
			}
		} catch {
			return null;
		}
		return null;
	}

	const encoded = encodeURIComponent(ip);

	if (process.env.GEO_HTTPS_PROVIDER === 'ipinfo') {
		const token = process.env.IPINFO_TOKEN;
		const url = token
			? `https://ipinfo.io/${encoded}/country?token=${encodeURIComponent(token)}`
			: `https://ipinfo.io/${encoded}/country`;
		const code = await fetchIso2(url, async (res) => (await res.text()).trim().toUpperCase());
		if (code) {
			lruSet(ip, code);
			return code;
		}
		return null;
	}

	// Primary HTTPS lookup: api.country.is (fast edge JSON, no key required)
	let code = await fetchIso2(`https://api.country.is/${encoded}`, async (res) => {
		const json = await res.json();
		return String(json?.country || '').toUpperCase();
	});

	// Fallback HTTPS lookup: ipwho.is
	if (!code) {
		code = await fetchIso2(`https://ipwho.is/${encoded}?fields=success,country_code`, async (res) => {
			const json = await res.json();
			return json?.success === true ? String(json.country_code || '').toUpperCase() : '';
		});
	}

	if (code) {
		lruSet(ip, code);
		return code;
	}
	return null;
}
