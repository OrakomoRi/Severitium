import express from 'express';
import { supabase } from './db.js';
import { BoundedQueue } from './queue.js';
import { createRateLimiter } from './rateLimit.js';
import { readPayload, validateCid, validateNick } from './validators.js';

export const nicknameRouter = express.Router();

const limiter = createRateLimiter({ maxRequests: 10, windowMs: 60_000 });

export const nicknameQueue = new BoundedQueue(
	'nickname',
	async ({ cid, nick }) => {
		// Ensure user row exists even if /api/nickname arrives ahead of /api/presence
		const { error: userErr } = await supabase.rpc('upsert_user', {
			p_fingerprint: cid,
		});
		if (userErr) throw userErr;

		const { error } = await supabase.rpc('add_nickname', {
			p_fingerprint: cid,
			p_nickname: nick,
		});
		if (error) throw error;
	},
	{ maxSize: 1000, keyFn: ({ cid, nick }) => `${cid}:${nick}` }
);

function handleNickname(req, res) {
	const payload = readPayload(req);
	const cid = validateCid(payload.cid);
	const nick = validateNick(payload.nick);
	if (!cid || !nick) return res.status(400).end();

	res.status(200).end();
	nicknameQueue.enqueue({ cid, nick });
}

nicknameRouter.get('/', limiter, handleNickname);
nicknameRouter.post('/', limiter, handleNickname);
