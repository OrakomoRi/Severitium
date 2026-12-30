/**
 * Bridge — communication layer between the bundle and the extension's background script.
 * Provides methods to fetch resources, get/set values, and open tabs
 * via CustomEvent messaging.
 */
export const Bridge = {
	_pending: new Map(),
	_initialized: false,

	/**
	 * Fetch a resource via external service (bypasses CORS)
	 *
	 * @param {string} url
	 * @param {'text'|'base64'|'json'} [format='text']
	 * @param {number} [timeout=30000]
	 * @returns {Promise<string|Object>}
	 */
	fetch(url, format = 'text', timeout = 30000) {
		return new Promise((resolve, reject) => {
			const id = this._uniqueUuid();
			const timer = setTimeout(() => {
				if (!this._pending.has(id)) return;
				this._pending.delete(id);
				reject(new Error(`Fetch timeout: ${url}`));
			}, timeout);

			this._pending.set(id, { resolve, reject, timer });

			window.dispatchEvent(new CustomEvent('severitium:fetch', {
				detail: { id, url, format }
			}));
		});
	},

	/**
	 * Get a value from long-term storage
	 *
	 * @param {string} key
	 * @param {*} [defaultVal='']
	 * @param {number} [timeout=10000]
	 * @returns {Promise<*>}
	 */
	getValue(key, defaultVal = '', timeout = 10000) {
		return new Promise((resolve, reject) => {
			const id = this._uniqueUuid();
			const timer = setTimeout(() => {
				if (!this._pending.has(id)) return;
				this._pending.delete(id);
				reject(new Error(`Store getValue timeout: ${key}`));
			}, timeout);

			this._pending.set(id, { resolve, reject, timer });

			window.dispatchEvent(new CustomEvent('severitium:store:get', {
				detail: { id, key, default: defaultVal }
			}));
		});
	},

	/**
	 * Save a value to long-term storage
	 *
	 * @param {string} key
	 * @param {*} value
	 * @param {number} [timeout=5000]
	 * @returns {Promise<void>}
	 */
	setValue(key, value, timeout = 5000) {
		// Older 1.10.0 hosts do not emit severitium:store:set:response; only wait when bridgeAck is advertised
		if (window.__SEVERITIUM__?.bridgeAck !== true) {
			window.dispatchEvent(new CustomEvent('severitium:store:set', {
				detail: { key, value }
			}));
			return Promise.resolve();
		}

		return new Promise((resolve, reject) => {
			const id = this._uniqueUuid();
			const timer = setTimeout(() => {
				if (!this._pending.has(id)) return;
				this._pending.delete(id);
				reject(new Error(`Store setValue timeout: ${key}`));
			}, timeout);

			this._pending.set(id, { resolve, reject, timer });

			window.dispatchEvent(new CustomEvent('severitium:store:set', {
				detail: { id, key, value }
			}));
		});
	},

	/**
	 * Open a URL in a new browser tab
	 *
	 * @param {string} url
	 */
	openTab(url) {
		window.dispatchEvent(new CustomEvent('severitium:open-tab', {
			detail: { url }
		}));
	},

	/**
	 * Notify the extension to update the script
	 *
	 * @param {string} hash - A unique identifier for the update
	 */
	updateScript(hash) {
		window.dispatchEvent(new CustomEvent('severitium:update', {
			detail: { hash }
		}));
	},

	/**
	 * Settle and clean up a pending request by id.
	 *
	 * @param {string} id
	 * @returns {{ resolve: Function, reject: Function, timer: number } | null}
	 * @private
	 */
	_takePending(id) {
		if (!id) return null;
		const pending = this._pending.get(id);
		if (!pending) return null;
		this._pending.delete(id);
		clearTimeout(pending.timer);
		return pending;
	},

	/**
	 * Initialize response listeners.
	 * Must be called once before any fetch/getValue calls.
	 */
	init() {
		if (this._initialized) return;
		this._initialized = true;

		window.addEventListener('severitium:fetch:response', (e) => {
			const { id, data, error } = e.detail || {};
			const pending = this._takePending(id);
			if (!pending) return;
			error ? pending.reject(new Error(error)) : pending.resolve(data);
		});

		window.addEventListener('severitium:store:response', (e) => {
			const { id, value, error } = e.detail || {};
			const pending = this._takePending(id);
			if (!pending) return;
			error ? pending.reject(new Error(error)) : pending.resolve(value);
		});

		window.addEventListener('severitium:store:set:response', (e) => {
			const { id, error } = e.detail || {};
			const pending = this._takePending(id);
			if (!pending) return;
			error ? pending.reject(new Error(error)) : pending.resolve();
		});
	},

	/**
	 * Generate a unique UUID for request tracking
	 * Ensures no collisions with pending requests
	 * 
	 * @returns {string} - A unique UUID
	 * @private
	 */
	_uniqueUuid() {
		let uuid;
		do {
			uuid = crypto.randomUUID();
		} while (this._pending.has(uuid));
		return uuid;
	}
};