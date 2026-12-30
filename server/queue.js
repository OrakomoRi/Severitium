/**
 * Bounded async queue (drop-oldest on overflow) with optional key coalescing
 * and graceful drain support for SIGTERM/SIGINT.
 */
export class BoundedQueue {
	constructor(name, handler, { maxSize = 1000, keyFn = null } = {}) {
		this.name = name;
		this.handler = handler;
		this.maxSize = maxSize;
		this.keyFn = keyFn;
		this.items = [];
		this.pendingKeys = new Set();
		this.processing = false;
		this.dropped = 0;
		this.failed = 0;
		this.lastDropLogAt = 0;
		this.accepting = true;
		this._drainPromise = null;
	}

	enqueue(item) {
		if (!this.accepting) return false;

		if (this.keyFn) {
			const k = this.keyFn(item);
			if (this.pendingKeys.has(k)) return true;
			this.pendingKeys.add(k);
		}

		if (this.items.length >= this.maxSize) {
			const evicted = this.items.shift();
			if (this.keyFn && evicted) {
				this.pendingKeys.delete(this.keyFn(evicted));
			}
			this.dropped += 1;
			const now = Date.now();
			if (now - this.lastDropLogAt > 10_000) {
				this.lastDropLogAt = now;
				console.warn(`[Queue:${this.name}] Full (${this.maxSize}), dropped oldest (total=${this.dropped})`);
			}
		}

		this.items.push(item);
		this._kick();
		return true;
	}

	_kick() {
		if (this.processing) return;
		this.processing = true;
		this._drainPromise = this._run().finally(() => {
			this.processing = false;
			this._drainPromise = null;
			if (this.items.length > 0 && this.accepting) {
				this._kick();
			}
		});
	}

	async _run() {
		while (this.items.length > 0) {
			const item = this.items.shift();
			if (this.keyFn) {
				this.pendingKeys.delete(this.keyFn(item));
			}
			try {
				await this.handler(item);
			} catch (err) {
				this.failed += 1;
				console.error(`[Queue:${this.name}] Item failed:`, err?.message || err);
			}
		}
	}

	stats() {
		return {
			size: this.items.length,
			maxSize: this.maxSize,
			dropped: this.dropped,
			failed: this.failed,
			processing: this.processing,
		};
	}

	async flush(timeoutMs = 8000) {
		this.accepting = false;
		if (!this.processing && this.items.length === 0) return true;

		if (this.items.length > 0 && !this.processing) {
			this._kick();
		}

		const deadline = new Promise((resolve) => {
			const timer = setTimeout(() => resolve(false), timeoutMs);
			timer.unref?.();
		});

		const done = (async () => {
			while (this.processing || this.items.length > 0) {
				if (this._drainPromise) {
					await this._drainPromise;
				} else if (this.items.length > 0) {
					this._kick();
				}
			}
			return true;
		})();

		return Promise.race([done, deadline]);
	}
}
