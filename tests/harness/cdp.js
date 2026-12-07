/**
 * Lightweight Chrome DevTools Protocol client built on Node's native WebSocket.
 */
export class CdpConnection {
	#ws = null;
	#nextId = 1;
	#pending = new Map();
	#listeners = new Map();
	#closed = false;

	/**
	 * Connect to a browser or target WebSocket debugging endpoint.
	 *
	 * @param {string} wsUrl
	 * @param {number} [timeoutMs=15000]
	 */
	async connect(wsUrl, timeoutMs = 15000) {
		if (typeof globalThis.WebSocket !== 'function') {
			throw new Error('Global WebSocket is required (Node.js 22+ is needed to run CDP tests).');
		}

		const ws = new globalThis.WebSocket(wsUrl);
		this.#ws = ws;

		await new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				cleanup();
				reject(new Error(`Timed out connecting to CDP WebSocket after ${timeoutMs}ms`));
			}, timeoutMs);

			function onOpen() {
				cleanup();
				resolve();
			}

			function onError(event) {
				cleanup();
				reject(new Error(`CDP WebSocket connection error: ${event?.message || 'unknown error'}`));
			}

			function cleanup() {
				clearTimeout(timer);
				ws.removeEventListener('open', onOpen);
				ws.removeEventListener('error', onError);
			}

			ws.addEventListener('open', onOpen);
			ws.addEventListener('error', onError);
		});

		ws.addEventListener('message', event => {
			this.#handleMessage(event.data);
		});

		ws.addEventListener('close', () => {
			this.#closed = true;
			this.#rejectAll(new Error('CDP WebSocket connection closed'));
		});
	}

	#handleMessage(raw) {
		let msg;
		try {
			msg = JSON.parse(typeof raw === 'string' ? raw : String(raw));
		} catch {
			return;
		}

		if (typeof msg.id === 'number') {
			const entry = this.#pending.get(msg.id);
			if (!entry) return;
			this.#pending.delete(msg.id);
			clearTimeout(entry.timer);
			if (msg.error) {
				entry.reject(new Error(`CDP ${entry.method} failed: ${msg.error.message}`));
			} else {
				entry.resolve(msg.result || {});
			}
			return;
		}

		if (msg.method) {
			const handlers = this.#listeners.get(msg.method);
			if (!handlers) return;
			for (const entry of handlers) {
				if (entry.sessionId !== undefined && entry.sessionId !== msg.sessionId) continue;
				entry.handler(msg.params || {}, msg.sessionId);
			}
		}
	}

	#rejectAll(error) {
		for (const [, entry] of this.#pending) {
			clearTimeout(entry.timer);
			entry.reject(error);
		}
		this.#pending.clear();
	}

	/**
	 * Send a CDP command and wait for its response.
	 *
	 * @param {string} method
	 * @param {object} [params]
	 * @param {string | undefined} [sessionId]
	 * @param {number} [timeoutMs=30000]
	 */
	send(method, params = {}, sessionId = undefined, timeoutMs = 30000) {
		if (this.#closed || !this.#ws || this.#ws.readyState !== globalThis.WebSocket.OPEN) {
			return Promise.reject(new Error(`Cannot send CDP command "${method}": socket is not open`));
		}

		const id = this.#nextId++;
		const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };

		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.#pending.delete(id);
				reject(new Error(`CDP command "${method}" timed out after ${timeoutMs}ms`));
			}, timeoutMs);

			this.#pending.set(id, { method, resolve, reject, timer });
			this.#ws.send(JSON.stringify(payload));
		});
	}

	/**
	 * Subscribe to a CDP event, optionally scoped to a flattened `sessionId`.
	 * Returns an unsubscribe function.
	 *
	 * @param {string} method
	 * @param {function(object, string | undefined): void} handler
	 * @param {string | undefined} [sessionId]
	 * @returns {function(): void}
	 */
	on(method, handler, sessionId = undefined) {
		let set = this.#listeners.get(method);
		if (!set) {
			set = new Set();
			this.#listeners.set(method, set);
		}
		const entry = { handler, sessionId };
		set.add(entry);
		return () => {
			set.delete(entry);
			if (set.size === 0) this.#listeners.delete(method);
		};
	}

	/**
	 * Wait for a single occurrence of a CDP event.
	 *
	 * @param {string} method
	 * @param {number} [timeoutMs=30000]
	 * @param {string | undefined} [sessionId]
	 */
	once(method, timeoutMs = 30000, sessionId = undefined) {
		return new Promise((resolve, reject) => {
			let off = () => {};
			const timer = setTimeout(() => {
				off();
				reject(new Error(`Timed out waiting for CDP event "${method}" after ${timeoutMs}ms`));
			}, timeoutMs);

			off = this.on(method, params => {
				clearTimeout(timer);
				off();
				resolve(params);
			}, sessionId);
		});
	}

	/**
	 * Create a thin session-scoped helper around a flattened CDP `sessionId`.
	 *
	 * @param {string} sessionId
	 */
	session(sessionId) {
		return {
			send: (method, params = {}, timeoutMs = 30000) => this.send(method, params, sessionId, timeoutMs),
			on: (method, handler) => this.on(method, handler, sessionId),
			once: (method, timeoutMs = 30000) => this.once(method, timeoutMs, sessionId),
		};
	}

	close() {
		this.#closed = true;
		this.#rejectAll(new Error('CDP connection closed'));
		this.#listeners.clear();
		if (this.#ws && this.#ws.readyState <= globalThis.WebSocket.OPEN) {
			try {
				this.#ws.close();
			} catch {
				// ignore
			}
		}
	}
}
