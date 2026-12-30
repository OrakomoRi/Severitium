import net from 'node:net';

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const LANG_RE = /^[a-z]{2}(?:-[a-zA-Z]{2})?$/;
const NICK_RE = /^[\p{L}\p{N}_.\- ]{1,32}$/u;
const CLAN_TAG_RE = /^\[[^\]]{1,16}\]\s*/;

export function pickString(val) {
	return typeof val === 'string' ? val.trim() : '';
}

export function validateCid(raw) {
	const cid = pickString(raw).toLowerCase();
	return UUID_V4_RE.test(cid) ? cid : null;
}

export function validateNick(raw) {
	if (typeof raw !== 'string') return null;
	const cleaned = raw.normalize('NFC').trim().replace(CLAN_TAG_RE, '').trim();
	if (cleaned.length < 1 || cleaned.length > 32) return null;
	if (!NICK_RE.test(cleaned)) return null;
	return cleaned;
}

export function validateVersion(raw) {
	if (raw === undefined || raw === null || raw === '') return null;
	const v = pickString(raw);
	if (v.length > 32 || !SEMVER_RE.test(v)) return null;
	return v;
}

export function validateLang(raw) {
	if (raw === undefined || raw === null || raw === '') return null;
	const l = pickString(raw).toLowerCase();
	if (l.length > 16 || !LANG_RE.test(l)) return null;
	return l;
}

export function normalizeIp(rawIp) {
	if (typeof rawIp !== 'string') return '';
	let ip = rawIp.trim();
	if (ip.startsWith('::ffff:')) {
		ip = ip.slice(7);
	}
	return net.isIP(ip) ? ip : '';
}

export function isPrivateOrLocalIp(ip) {
	if (!ip) return true;
	const kind = net.isIP(ip);
	if (kind === 4) {
		const [a, b] = ip.split('.').map(Number);
		return (
			a === 0 ||
			a === 10 ||
			a === 127 ||
			(a === 100 && b >= 64 && b <= 127) ||
			(a === 169 && b === 254) ||
			(a === 172 && b >= 16 && b <= 31) ||
			(a === 192 && b === 168) ||
			a >= 224
		);
	}
	if (kind === 6) {
		const low = ip.toLowerCase();
		return (
			low === '::' ||
			low === '::1' ||
			low.startsWith('fc') ||
			low.startsWith('fd') ||
			low.startsWith('fe80:') ||
			low.startsWith('ff')
		);
	}
	return true;
}

export function readPayload(req) {
	if (req.method === 'POST' && req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
		return req.body;
	}
	return req.query;
}

export function sanitizeUserAgent(rawUa) {
	if (typeof rawUa !== 'string') return null;
	const trimmed = rawUa.trim();
	return trimmed ? trimmed.slice(0, 256) : null;
}
