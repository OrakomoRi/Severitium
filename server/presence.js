import express from 'express';
import { supabase } from './db.js';
import { BoundedQueue } from './queue.js';
import { createRateLimiter } from './rateLimit.js';
import { readPayload, validateCid } from './validators.js';

export const presenceRouter = express.Router();

const limiter = createRateLimiter({ maxRequests: 30, windowMs: 60_000 });

export const presenceQueue = new BoundedQueue(
	'presence',
	async ({ cid }) => {
		const { error } = await supabase.rpc('upsert_user', {
			p_fingerprint: cid,
		});
		if (error) throw error;
	},
	{ maxSize: 1000, keyFn: ({ cid }) => cid }
);

function handlePresence(req, res) {
	const payload = readPayload(req);
	const cid = validateCid(payload.cid);
	if (!cid) return res.status(400).end();

	res.status(200).end();
	presenceQueue.enqueue({ cid });
}

presenceRouter.get('/', limiter, handlePresence);
presenceRouter.post('/', limiter, handlePresence);
