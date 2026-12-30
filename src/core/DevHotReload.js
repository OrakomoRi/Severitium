import { Bridge } from './Bridge.js';

export class DevHotReload {
	constructor(source, severitium, injector, logger, intervalMs = 700) {
		this.source = source.endsWith('/') ? source : `${source}/`;
		this.severitium = severitium;
		this.injector = injector;
		this.logger = logger;
		this.intervalMs = intervalMs;
		this._timer = null;
		this._inFlight = false;
		this._stopped = false;
		this._tokens = null;
		this._offline = false;
	}

	start() {
		if (this._timer) return;
		this._stopped = false;
		this._poll();
		this._timer = setInterval(() => this._poll(), this.intervalMs);
		this.logger.log(`[DevHotReload] Watching ${this.source}`, 'info');
	}

	stop() {
		this._stopped = true;
		if (!this._timer) return;
		clearInterval(this._timer);
		this._timer = null;
	}

	_assertNotHTML(content, url) {
		const trimmed = content.trimStart();
		if (trimmed.startsWith('<') || trimmed.startsWith('The page could not be found') || trimmed.includes('NOT_FOUND')) {
			throw new Error(`Received error page instead of resource: ${url}`);
		}
	}

	async _poll() {
		if (this._inFlight || this._stopped) return;
		this._inFlight = true;

		try {
			const manifest = await Bridge.fetch(`${this.source}__dev-manifest.json?t=${Date.now()}`, 'json', 5000);
			if (this._stopped || !manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return;

			if (this._offline) {
				this._offline = false;
				this.logger.log('[DevHotReload] Reconnected to dev server', 'info');
			}

			if (!this._tokens) {
				this._tokens = { ...manifest };
				return;
			}

			const prev = this._tokens;

			if (manifest.css && manifest.css !== prev.css) {
				await this._reloadCSS();
				if (this._stopped) return;
				this._tokens.css = manifest.css;
			}
			if (manifest.icons && manifest.icons !== prev.icons) {
				await this._reloadIcons();
				if (this._stopped) return;
				this._tokens.icons = manifest.icons;
			}
			if (manifest.variables && manifest.variables !== prev.variables) {
				await this._reloadVariables();
				if (this._stopped) return;
				this._tokens.variables = manifest.variables;
			}
			if ((manifest.js && manifest.js !== prev.js) || (manifest.loader && manifest.loader !== prev.loader)) {
				this._tokens.js = manifest.js;
				this._tokens.loader = manifest.loader;
				this.logger.log('[DevHotReload] JS/loader changed — reload the page (F5) to apply', 'warn');
			}
		} catch {
			if (!this._offline) {
				this._offline = true;
				this.logger.log('[DevHotReload] Dev server unreachable, waiting...', 'warn');
			}
		} finally {
			this._inFlight = false;
		}
	}

	async _reloadCSS() {
		const url = `${this.source}style.release.min.css?t=${Date.now()}`;
		const css = await Bridge.fetch(url, 'text', 10000);
		if (this._stopped) return;
		this._assertNotHTML(css, url);
		this.severitium.CSS['main'] = css;
		this.injector.applyCSS('main');
		this.logger.log('[DevHotReload] CSS updated', 'success');
	}

	async _reloadIcons() {
		const url = `${this.source}icons.release.min.css?t=${Date.now()}`;
		const css = await Bridge.fetch(url, 'text', 10000);
		if (this._stopped) return;
		this._assertNotHTML(css, url);
		this.severitium.icons['main'] = css;
		this.injector.applyIcons('main');
		this.logger.log('[DevHotReload] Icons updated', 'success');
	}

	async _reloadVariables() {
		const url = `${this.source}variables.json?t=${Date.now()}`;
		const json = await Bridge.fetch(url, 'json', 10000);
		if (this._stopped || !json?.variables) return;

		let store = this.severitium.theme;
		try {
			const raw = localStorage.getItem('SeveritiumThemes');
			if (raw) {
				const parsed = JSON.parse(raw);
				if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) store = parsed;
			}
		} catch {}

		if (!store || typeof store !== 'object' || Array.isArray(store)) store = { active: 'default', themes: {} };
		if (!store.themes || typeof store.themes !== 'object' || Array.isArray(store.themes)) store.themes = {};

		store.themes.default = {
			id: 'default',
			name: 'Default',
			timestamp: json.timestamp || new Date().toISOString(),
			variables: json.variables,
		};

		for (const id of Object.keys(store.themes)) {
			if (id === 'default') continue;
			const theme = store.themes[id];
			if (!theme?.variables) continue;
			for (const key of Object.keys(json.variables)) {
				if (!(key in theme.variables)) {
					theme.variables[key] = json.variables[key];
				}
			}
		}

		try {
			localStorage.setItem('SeveritiumThemes', JSON.stringify(store));
		} catch (error) {
			this.logger.log(`[DevHotReload] Failed to persist themes: ${error}`, 'warn');
		}
		this.severitium.theme = store;
		this.injector.applyTheme();
		this.logger.log('[DevHotReload] Variables updated', 'success');
	}
}
