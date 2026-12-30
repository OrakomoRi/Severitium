import { normalizeIp } from './validators.js';

const MAX_TRACKED_IPS = 5000;

/**
 * Memory-bounded sliding-window rate limiter keyed by validated IP.
 * Never logs IP addresses.
 */
export function createRateLimiter({ maxRequests, windowMs }) {
	/** @type {Map<string, number[]>} */
	const buckets = new Map();

	const gcTimer = setInterval(() => {
		const cutoff = Date.now() - windowMs;
		for (const [key, timestamps] of buckets) {
			const fresh = timestamps.filter((t) => t > cutoff);
			if (fresh.length === 0) {
				buckets.delete(key);
			} else {
				buckets.set(key, fresh);
			}
		}
	}, Math.max(windowMs, 30_000));
	gcTimer.unref?.();

	return function rateLimitMiddleware(req, res, next) {
		const ip = normalizeIp(req.ip);
		const key = ip || 'unknown';
		const now = Date.now();
		const cutoff = now - windowMs;

		let timestamps = buckets.get(key);
		if (!timestamps) {
			while (buckets.size >= MAX_TRACKED_IPS) {
				const oldestKey = buckets.keys().next().value;
				if (oldestKey === undefined) break;
				buckets.delete(oldestKey);
			}
			timestamps = [];
		} else {
			timestamps = timestamps.filter((t) => t > cutoff);
		}

		if (timestamps.length >= maxRequests) {
			res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
			return res.status(429).end();
		}

		timestamps.push(now);
		buckets.set(key, timestamps);
		return next();
	};
}
