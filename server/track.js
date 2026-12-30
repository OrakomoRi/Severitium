import express from 'express';
import { supabase } from './db.js';
import { getCountry } from './geo.js';
import { BoundedQueue } from './queue.js';
import { createRateLimiter } from './rateLimit.js';
import {
	readPayload,
	sanitizeUserAgent,
	validateCid,
	validateLang,
	validateVersion,
} from './validators.js';

export const trackRouter = express.Router();

const limiter = createRateLimiter({ maxRequests: 10, windowMs: 60_000 });
const MAX_INFLIGHT_GEO = 4;
let inFlightGeo = 0;

export const trackQueue = new BoundedQueue(
	'track',
	async ({ cid, userAgent, version, language, country }) => {
		const { data: userId, error: userErr } = await supabase.rpc('upsert_user', {
			p_fingerprint: cid,
		});
		if (userErr) throw userErr;

		// Raw IP is never stored or forwarded to Supabase
		const { error: insertErr } = await supabase.from('events').insert({
			user_id: userId,
			user_agent: userAgent,
			language,
			version,
			country,
		});
		if (insertErr) throw insertErr;
	},
	{ maxSize: 1000 }
);

function handleTrack(req, res) {
	const payload = readPayload(req);
	const cid = validateCid(payload.cid);
	if (!cid) return res.status(400).end();

	const version = validateVersion(payload.v ?? payload.version);
	const language = validateLang(payload.l ?? payload.language);
	const userAgent = sanitizeUserAgent(req.headers['user-agent']);
	const rawIp = req.ip || '';

	// Release client immediately; IP is used strictly for in-memory ISO-2 lookup and discarded
	res.status(200).end();

	if (inFlightGeo >= MAX_INFLIGHT_GEO) {
		trackQueue.enqueue({ cid, userAgent, version, language, country: null });
		return;
	}

	inFlightGeo += 1;
	getCountry(rawIp)
		.then((country) => {
			trackQueue.enqueue({ cid, userAgent, version, language, country });
		})
		.catch(() => {
			trackQueue.enqueue({ cid, userAgent, version, language, country: null });
		})
		.finally(() => {
			inFlightGeo -= 1;
		});
}

trackRouter.get('/', limiter, handleTrack);
trackRouter.post('/', limiter, handleTrack);
