import { getLatestStable, resolveFirstReachable } from '../_stable.js';

export default async function handler(req, res) {
	res.setHeader('Access-Control-Allow-Origin', '*');
	res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');

	let latest;
	try {
		latest = getLatestStable();
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}

	const candidates = [
		`https://github.com/OrakomoRi/Severitium/releases/download/${latest.version}/severitium.client.js`,
	];

	if (latest.hash && /^[0-9a-f]{40}$/i.test(latest.hash)) {
		candidates.push(
			`https://cdn.statically.io/gh/OrakomoRi/Severitium@${latest.hash}/release/severitium.client.js`,
			`https://raw.githubusercontent.com/OrakomoRi/Severitium/${latest.hash}/release/severitium.client.js`
		);
	}

	const target = await resolveFirstReachable(candidates);
	if (!target) {
		return res.status(502).json({ error: 'All upstream mirrors unreachable', version: latest.version });
	}

	return res.redirect(302, target);
}
