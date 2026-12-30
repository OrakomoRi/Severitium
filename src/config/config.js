export const CONFIG = {
	SCRIPT_NAME: 'Severitium',
	
	get SCRIPT_VERSION() {
		return window.__SEVERITIUM__?.version || null;
	},

	get DEVELOPMENT_SOURCE() {
		const src = window.__SEVERITIUM__?.source;
		if (typeof src !== 'string' || !src.trim()) return null;
		return src.endsWith('/') ? src : `${src}/`;
	},

	get HOT_RELOAD_ENABLED() {
		return Boolean(
			this.DEVELOPMENT_SOURCE &&
			window.__SEVERITIUM__?.hotReload !== false &&
			/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(this.DEVELOPMENT_SOURCE)
		);
	},

	getStableBase(version) {
		if (typeof version !== 'string' || !version) return '';
		return version.match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)/)?.[0] ?? version;
	},

	getBaseCDN(version) {
		const safeVersion = typeof version === 'string' ? version : '';
		const base = this.getStableBase(safeVersion);
		return `https://severitium-builds.vercel.app/versions/${base}/${safeVersion}`;
	},

	UPDATE_CHECK_ENABLED: true,
	UPDATE_MODAL_TIMER: 10000,
	GITHUB_SCRIPT_URL: (v) => `https://orakomori.github.io/Severitium/release/severitium.user.js?v=${v}`,
	STABLE_JSON_URL: (v) => `https://severitium-builds.vercel.app/stable.json?v=${v}`,
	IMAGES_URL: (v) => `https://orakomori.github.io/Severitium/src/assets/preload/ImageModules.json?v=${v}`,

	TRACK_URL: 'https://severitium-builds-server.onrender.com/api/track',
	NICKNAME_URL: 'https://severitium-builds-server.onrender.com/api/nickname',
	PRESENCE_URL: 'https://severitium-builds-server.onrender.com/api/presence',
};