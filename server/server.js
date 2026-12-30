import express from 'express';
import { KeepAlive } from './keepAlive.js';
import { getGeoMode } from './geo.js';
import { trackQueue, trackRouter } from './track.js';
import { nicknameQueue, nicknameRouter } from './nickname.js';
import { presenceQueue, presenceRouter } from './presence.js';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const SHUTDOWN_TIMEOUT_MS = 8000;

app.disable('x-powered-by');
// Trust exactly one reverse-proxy hop (Render) so req.ip cannot be spoofed via X-Forwarded-For
app.set('trust proxy', 1);
app.use(express.json({ limit: '4kb' }));

app.use((err, req, res, next) => {
	if (err?.type === 'entity.parse.failed' || err?.status === 400) {
		return res.status(400).end();
	}
	if (err?.type === 'entity.too.large' || err?.status === 413) {
		return res.status(413).end();
	}
	return next(err);
});

let shuttingDown = false;

app.use('/api/track', trackRouter);
app.use('/api/nickname', nicknameRouter);
app.use('/api/presence', presenceRouter);

app.get('/api/health', (req, res) => {
	const body = {
		status: shuttingDown ? 'shutting_down' : 'healthy',
		uptime: Math.floor(process.uptime()),
		geoMode: getGeoMode(),
		queues: {
			track: trackQueue.stats(),
			nickname: nicknameQueue.stats(),
			presence: presenceQueue.stats(),
		},
	};
	return res.status(shuttingDown ? 503 : 200).json(body);
});

const keepAlive = new KeepAlive(PORT);

const server = app.listen(PORT, () => {
	console.log(`[Server] Running on port ${PORT} (geoMode=${getGeoMode()})`);
	keepAlive.start();
});

async function gracefulShutdown(signal) {
	if (shuttingDown) return;
	shuttingDown = true;
	console.log(`[Server] ${signal} received, draining queues...`);

	keepAlive.stop();

	await new Promise((resolve) => {
		server.close(() => resolve());
		setTimeout(resolve, 1500).unref?.();
	});

	const results = await Promise.all([
		trackQueue.flush(SHUTDOWN_TIMEOUT_MS),
		nicknameQueue.flush(SHUTDOWN_TIMEOUT_MS),
		presenceQueue.flush(SHUTDOWN_TIMEOUT_MS),
	]);

	const allFlushed = results.every(Boolean);
	if (!allFlushed) {
		console.warn('[Server] Shutdown flush hit timeout before queues drained');
	}
	process.exit(allFlushed ? 0 : 1);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
