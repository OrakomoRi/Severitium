import { Bridge } from './Bridge.js';
import { DevStatusBanner } from './DevRuntime.js';

export class DevHotReload {
	constructor(source, severitium, injector, logger, intervalMs = 700, runtime = null, initialManifest = null, initialSwapResult = null) {
		this.source = source.endsWith('/') ? source : `${source}/`;
		this.severitium = severitium;
		this.injector = injector;
		this.logger = logger;
		this.intervalMs = intervalMs;
		this.runtime = runtime;
		this.status = new DevStatusBanner();
		this._timer = null;
		this._inFlight = false;
		this._stopped = false;
		this._tokens = initialManifest && typeof initialManifest === 'object' && !Array.isArray(initialManifest)
			? {
				css: initialManifest.css,
				icons: initialManifest.icons,
				variables: initialManifest.variables,
				js: initialManifest.js,
				loader: initialManifest.loader,
			}
			: null;
		this._initialSwapResult = initialSwapResult;
		this._offline = false;
		this._lastBuildError = null;
		this._loaderStale = false;
	}

	start() {
		if (this._timer) return;
		this._stopped = false;
		if (this._initialSwapResult?.error) {
			this._reportJsSwap(this._initialSwapResult);
		}
		this._initialSwapResult = null;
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
		if (trimmed.startsWith('<') || trimmed.startsWith('The page could not be found') || trimmed.startsWith('NOT_FOUND')) {
			throw new Error(`Received error page instead of resource: ${url}`);
		}
	}

	_clearOrRestoreLoaderSticky() {
		if (this._loaderStale) {
			this.status.sticky('Loader changed. Press F5 to apply.', 'warn');
		} else {
			this.status.clearSticky();
		}
	}

	_reportJsSwap(result) {
		if (result.error) {
			const msg = result.error?.message || String(result.error);
			console.error('[DevHotReload] JS hot-reload error:', result.error);
			if (result.restored) {
				this.status.sticky(`JS error: ${msg}\nPrevious version restored.`, 'err');
				this.logger.log(`[DevHotReload] JS error (${msg}) — previous version restored`, 'error');
			} else {
				this.status.sticky(`JS error: ${msg}\nSeveritium JS is off until next save.`, 'err');
				this.logger.log(`[DevHotReload] JS error (${msg}) — rollback unavailable`, 'error');
			}
			return;
		}

		this._clearOrRestoreLoaderSticky();
		if (result.warnings.length > 0) {
			console.warn('[DevHotReload] JS cleanup warnings:', result.warnings);
			this.status.flash(`JS reloaded in ${result.ms} ms (${result.warnings.length} cleanup warnings)`, 'warn', 3000);
			this.logger.log(`[DevHotReload] JS reloaded in ${result.ms}ms (${result.warnings.length} warnings)`, 'warn');
		} else {
			this.status.flash(`JS reloaded in ${result.ms} ms`, 'ok', 2000);
			this.logger.log(`[DevHotReload] JS reloaded in ${result.ms}ms`, 'success');
		}
	}

	async _poll() {
		if (this._inFlight || this._stopped) return;
		this._inFlight = true;

		try {
			let manifest;
			try {
				manifest = await Bridge.fetch(`${this.source}__dev-manifest.json?t=${Date.now()}`, 'json', 5000);
			} catch {
				if (!this._offline) {
					this._offline = true;
					this.logger.log('[DevHotReload] Dev server unreachable, waiting...', 'warn');
				}
				return;
			}

			if (this._stopped || !manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return;

			if (this._offline) {
				this._offline = false;
				this.logger.log('[DevHotReload] Reconnected to dev server', 'info');
			}

			const errorEntries = manifest.errors && typeof manifest.errors === 'object'
				? Object.entries(manifest.errors).filter(([, msg]) => Boolean(msg))
				: [];
			const buildErrorText = errorEntries.length > 0
				? errorEntries.map(([k, msg]) => {
					const lines = String(msg).split(/\r?\n/).filter(Boolean).slice(0, 3).join('\n');
					return `[${k}] ${lines}`;
				}).join('\n')
				: null;

			if (buildErrorText !== this._lastBuildError) {
				this._lastBuildError = buildErrorText;
				if (buildErrorText) {
					this.status.sticky(`Build failed:\n${buildErrorText}`, 'err');
					this.logger.log(`[DevHotReload] Build failed: ${buildErrorText}`, 'error');
				} else if (!this._tokens || manifest.js === this._tokens.js) {
					this._clearOrRestoreLoaderSticky();
				}
			}

			if (!this._tokens) {
				this._tokens = {
					css: manifest.css,
					icons: manifest.icons,
					variables: manifest.variables,
					js: manifest.js,
					loader: manifest.loader,
				};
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
			if (manifest.js && manifest.js !== prev.js) {
				await this._reloadJS(manifest.js);
				if (this._stopped) return;
			}
			if (manifest.loader && manifest.loader !== prev.loader) {
				this._tokens.loader = manifest.loader;
				this._loaderStale = true;
				this.status.sticky('Loader changed. Press F5 to apply.', 'warn');
				this.logger.log('[DevHotReload] Loader changed — press F5 to apply', 'warn');
			}
		} catch (error) {
			this.logger.log(`[DevHotReload] Update error: ${error?.message || error}`, 'error');
		} finally {
			this._inFlight = false;
		}
	}

	async _reloadJS(nextToken) {
		if (!this.runtime) {
			this._tokens.js = nextToken;
			this.status.sticky('JS changed. Press F5 to apply.', 'warn');
			this.logger.log('[DevHotReload] JS changed — reload the page (F5) to apply', 'warn');
			return;
		}

		const url = `${this.source}script.release.min.js?t=${Date.now()}`;
		const source = await Bridge.fetch(url, 'text', 10000);
		if (this._stopped) return;
		this._assertNotHTML(source, url);

		// Commit token before execution so a broken bundle runs once instead of retrying every 700ms
		this._tokens.js = nextToken;
		const swapResult = this.runtime.swap(source);
		if (!swapResult.error) {
			this.severitium.JS['main'] = source;
		}
		this._reportJsSwap(swapResult);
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
