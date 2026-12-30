import { Bridge } from './Bridge.js';
import { LoadingScreen } from './LoadingScreen.js';
import { CONFIG } from '../config/config.js';
import { compareVersions } from '../libs/loader/CompareVersions/compareversions.min.js';
import { _detectLanguage } from '../utils/_detectLanguage.js';

const TEST_SERVER_RE = /(^|\.)[^.]*test[^.]*\.(?:[^.]+\.)?(tankionline\.com|3dtank\.com)$/i;
const NICK_SYNC_KEY = 'SeveritiumNickSync';
const TELEMETRY_KEY = 'SeveritiumTelemetryEnabled';
const NICK_SYNC_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_NICK_SYNC_ENTRIES = 20;

export class ResourceLoader {
	constructor(version, season, logger) {
		this.version = version;
		this.season = season;
		this.logger = logger;
		this.loadingScreen = null;
		this.imageLinks = [];
		this.criticalError = false;
		this.telemetryEnabled = true;
		this._clientId = null;
		this._clientIdPromise = null;
		this._nickSyncCache = null;
		this._nickSyncInFlight = new Set();
		this._nicknameListenerAttached = false;
		this._telemetryListenerAttached = false;
		this.translations = this.getTranslations();
	}

	getTranslations() {
		const translations = {
			en: { errorTitle: 'Critical resources failed to load', errorMessage: 'Unable to load essential resources. Please reload the page and try again later.' },
			ru: { errorTitle: 'Критическая ошибка загрузки', errorMessage: 'Не удалось загрузить основные ресурсы. Пожалуйста, перезагрузите страницу и попробуйте позже.' },
			uk: { errorTitle: 'Критична помилка завантаження', errorMessage: 'Не вдалося завантажити основні ресурси. Будь ласка, перезавантажте сторінку і спробуйте пізніше.' },
			nl: { errorTitle: 'Kritieke bronnen konden niet laden', errorMessage: 'Kan essentiële bronnen niet laden. Laad de pagina opnieuw en probeer het later.' },
			pl: { errorTitle: 'Błąd ładowania krytycznych zasobów', errorMessage: 'Nie można załadować niezbędnych zasobów. Odśwież stronę i spróbuj ponownie.' },
			pt: { errorTitle: 'Falha ao carregar recursos críticos', errorMessage: 'Não foi possível carregar recursos essenciais. Recarregue a página e tente novamente.' },
			de: { errorTitle: 'Kritische Ressourcen konnten nicht geladen werden', errorMessage: 'Wesentliche Ressourcen konnten nicht geladen werden. Bitte laden Sie die Seite neu und versuchen Sie es später.' },
			ja: { errorTitle: 'リソースの読み込みに失敗しました', errorMessage: '必須リソースを読み込めませんでした。ページをリロードして、後でもう一度お試しください。' },
			es: { errorTitle: 'Error al cargar recursos críticos', errorMessage: 'No se pudieron cargar los recursos esenciales. Recargue la página e inténtelo de nuevo más tarde.' },
			fr: { errorTitle: 'Échec du chargement des ressources critiques', errorMessage: 'Impossible de charger les ressources essentielles. Rechargez la page et réessayez plus tard.' },
			tr: { errorTitle: 'Kritik kaynaklar yüklenemedi', errorMessage: 'Temel kaynaklar yüklenemedi. Lütfen sayfayı yenileyin ve daha sonra tekrar deneyin.' },
			cs: { errorTitle: 'Kritické zdroje se nepodařilo načíst', errorMessage: 'Nepodařilo se načíst základní zdroje. Obnovte stránku a zkuste to znovu.' },
			hi: { errorTitle: 'महत्वपूर्ण संसाधन लोड नहीं हो सके', errorMessage: 'आवश्यक संसाधन लोड नहीं हो सके। कृपया पृष्ठ को पुनः लोड करें और बाद में पुनः प्रयास करें।' },
		};
		return translations[_detectLanguage()] || translations.en;
	}

	_isTestServer() {
		return TEST_SERVER_RE.test(window.location?.hostname || '');
	}

	_canSendTelemetry() {
		return !CONFIG.DEVELOPMENT_SOURCE && !this._isTestServer() && this.telemetryEnabled;
	}

	async _loadTelemetryPreference() {
		let enabled = true;
		try {
			const stored = await Bridge.getValue(TELEMETRY_KEY, null);
			if (stored === false || stored === 'false') {
				enabled = false;
			} else if (stored === true || stored === 'true') {
				enabled = true;
			} else {
				enabled = localStorage.getItem(TELEMETRY_KEY) !== 'false';
			}
		} catch {
			try {
				enabled = localStorage.getItem(TELEMETRY_KEY) !== 'false';
			} catch {
				enabled = true;
			}
		}

		this.telemetryEnabled = enabled;
		try {
			localStorage.setItem(TELEMETRY_KEY, enabled ? 'true' : 'false');
		} catch {}
		return enabled;
	}

	async getClientId() {
		if (this._clientId) return this._clientId;
		if (this._clientIdPromise) return this._clientIdPromise;

		this._clientIdPromise = (async () => {
			let clientId = '';
			try {
				clientId = await Bridge.getValue('SeveritiumClientId', '');
			} catch (e) {
				this.logger.log(`Failed to read client ID: ${e}`, 'warn');
			}
			if (!clientId) {
				clientId = crypto.randomUUID();
				try {
					await Bridge.setValue('SeveritiumClientId', clientId);
				} catch (e) {
					this.logger.log(`Failed to save client ID: ${e}`, 'warn');
				}
			}
			this._clientId = clientId;
			return clientId;
		})();

		try {
			return await this._clientIdPromise;
		} finally {
			this._clientIdPromise = null;
		}
	}

	async _presence(clientId) {
		if (!this._canSendTelemetry()) return;
		try {
			const params = new URLSearchParams({ cid: clientId });
			await Bridge.fetch(`${CONFIG.PRESENCE_URL}?${params}`, 'text');
		} catch (e) {
			this.logger.log(`Presence failed: ${e}`, 'warn');
		}
	}

	async _track(clientId) {
		if (!this._canSendTelemetry()) return;
		try {
			const params = new URLSearchParams({
				cid: clientId,
				v: this.version,
				l: _detectLanguage(),
			});
			await Bridge.fetch(`${CONFIG.TRACK_URL}?${params}`, 'text');
			this.logger.log('Tracking request sent', 'info');
		} catch (e) {
			this.logger.log(`Tracking failed: ${e}`, 'warn');
		}
	}

	async _getNickSyncCache(clientId) {
		if (this._nickSyncCache && this._nickSyncCache.cid === clientId) {
			return this._nickSyncCache;
		}
		let stored = null;
		try {
			stored = await Bridge.getValue(NICK_SYNC_KEY, null);
		} catch {}
		if (stored && typeof stored === 'object' && stored.cid === clientId && stored.nicks && typeof stored.nicks === 'object') {
			this._nickSyncCache = { cid: clientId, nicks: { ...stored.nicks } };
		} else {
			this._nickSyncCache = { cid: clientId, nicks: {} };
		}
		return this._nickSyncCache;
	}

	_initNicknameTracking() {
		if (this._nicknameListenerAttached) return;
		this._nicknameListenerAttached = true;

		window.addEventListener('severitium:nickname', async (e) => {
			if (!this._canSendTelemetry()) return;
			const nick = typeof e.detail?.nick === 'string' ? e.detail.nick.trim() : '';
			if (!nick || this._nickSyncInFlight.has(nick)) return;

			this._nickSyncInFlight.add(nick);
			try {
				const clientId = await this.getClientId();
				const cache = await this._getNickSyncCache(clientId);
				const now = Date.now();

				for (const [key, ts] of Object.entries(cache.nicks)) {
					if (typeof ts !== 'number' || now - ts >= NICK_SYNC_TTL_MS) {
						delete cache.nicks[key];
					}
				}

				if (Object.hasOwn(cache.nicks, nick) && typeof cache.nicks[nick] === 'number' && now - cache.nicks[nick] < NICK_SYNC_TTL_MS) {
					return;
				}

				if (!this._canSendTelemetry()) return;
				this.logger.log(`Nickname changed: ${nick}`, 'info');

				const params = new URLSearchParams({ cid: clientId, nick });
				await Bridge.fetch(`${CONFIG.NICKNAME_URL}?${params}`, 'text');

				cache.nicks[nick] = Date.now();
				const entries = Object.entries(cache.nicks);
				if (entries.length > MAX_NICK_SYNC_ENTRIES) {
					entries.sort((a, b) => b[1] - a[1]);
					cache.nicks = Object.fromEntries(entries.slice(0, MAX_NICK_SYNC_ENTRIES));
				}
				await Bridge.setValue(NICK_SYNC_KEY, cache);
			} catch (err) {
				this.logger.log(`Nickname tracking failed: ${err}`, 'warn');
			} finally {
				this._nickSyncInFlight.delete(nick);
			}
		});
	}

	async load() {
		const devSource = CONFIG.DEVELOPMENT_SOURCE;

		this.loadingScreen = LoadingScreen.add(CONFIG.SCRIPT_NAME);
		let severitium;

		if (!this._telemetryListenerAttached) {
			this._telemetryListenerAttached = true;
			window.addEventListener('severitium:telemetry-change', (e) => {
				this.telemetryEnabled = e.detail?.enabled !== false;
			});
			window.addEventListener('storage', (e) => {
				if (e.key === TELEMETRY_KEY) {
					this.telemetryEnabled = e.newValue !== 'false';
				}
			});
		}

		try {
			await this._loadTelemetryPreference();

			if (!devSource && !this._isTestServer()) {
				this._initNicknameTracking();
				if (this._canSendTelemetry()) {
					try {
						const clientId = await this.getClientId();
						this._presence(clientId);
					} catch (e) {
						this.logger.log(`Presence init failed: ${e}`, 'warn');
					}
				}
			}
			severitium = {
				theme: {},
				CSS: {},
				JS: {},
				icons: {},
				images: {},
				version: this.version,
				name: CONFIG.SCRIPT_NAME,
			};

			if (devSource) {
				this.logger.log(`Strategy: dev | Source: ${devSource} | Season: ${this.season}`, 'info');
				await this._loadFromDevSource(severitium, devSource);
			} else {
				const cachedVersion = await Bridge.getValue('SeveritiumVersion', '');
				const lastSeason = await Bridge.getValue('SeveritiumSeason', '');
				const isSeasonChanged = lastSeason !== this.season;
				const isSameVersion = cachedVersion === this.version;

				const loadStrategy = this._determineStrategy(isSameVersion, isSeasonChanged);

				this.logger.log(
					`Strategy: ${loadStrategy} | Version: ${this.version} (cached: ${cachedVersion}) | Season: ${this.season} (last: ${lastSeason})`,
					'info'
				);

				this.imageLinks = await this._fetchImageLinks();

				switch (loadStrategy) {
					case 'cache':
						await this._loadFromCache(severitium);
						break;
					case 'images-only':
						await this._loadImagesOnly(severitium);
						break;
					case 'full':
						await this._loadEverything(severitium);
						break;
				}
			}
		} catch (error) {
			this.logger.log(`Resource loading failed: ${error}`, 'error');
			this.hideLoadingScreen();
			throw error;
		}

		if (this.criticalError) {
			this.hideLoadingScreen();
			await window.Nuntaria.error(
				this.translations.errorTitle,
				this.translations.errorMessage,
				{
					theme: 'glass',
					background: 'rgba(0, 0, 0, .5)',
					position: 'top-right',
					timer: 5e3
				}
			);
			throw new Error('Critical resources failed to load');
		}

		return severitium;
	}

	hideLoadingScreen() {
		if (this.loadingScreen) {
			LoadingScreen.remove(this.loadingScreen);
			this.loadingScreen = null;
		}
	}

	getImageLinks() {
		return this.imageLinks.map(el => ({
			...el,
			url: el.url.replace('SEASON_PLACEHOLDER', this.season) + `?v=${this.version}`
		}));
	}

	_determineStrategy(isSameVersion, isSeasonChanged) {
		if (isSameVersion && !isSeasonChanged) return 'cache';
		if (isSameVersion && isSeasonChanged) return 'images-only';
		return 'full';
	}

	async _fetchImageLinks() {
		try {
			const data = await Bridge.fetch(CONFIG.IMAGES_URL(this.version), 'json');
			this.logger.log(`Loaded ${data?.length ?? 0} image links`, 'info');
			return data ?? [];
		} catch (error) {
			this.logger.log(`Failed to load image links: ${error}`, 'error');
			return [];
		}
	}

	async _readExistingThemes() {
		const raw = localStorage.getItem('SeveritiumThemes');
		if (raw) {
			try {
				const parsed = JSON.parse(raw);
				if (parsed && typeof parsed === 'object') {
					return {
						active: parsed.active || 'default',
						themes: parsed.themes && typeof parsed.themes === 'object' ? parsed.themes : {},
					};
				}
			} catch {}
		}

		const stored = await Bridge.getValue('SeveritiumThemes', { active: 'default', themes: {} });
		if (stored && typeof stored === 'object') {
			return {
				active: stored.active || 'default',
				themes: stored.themes && typeof stored.themes === 'object' ? stored.themes : {},
			};
		}

		return { active: 'default', themes: {} };
	}

	async _fetchDevImageLinks(source) {
		try {
			const data = await Bridge.fetch(`${source}ImageModules.json?t=${Date.now()}`, 'json');
			if (Array.isArray(data)) {
				this.logger.log(`Loaded ${data.length} dev image links`, 'info');
				return data;
			}
		} catch (error) {
			this.logger.log(`Dev image links unavailable, falling back to remote: ${error}`, 'warn');
		}
		return this._fetchImageLinks();
	}

	async _loadFromDevSource(severitium, source) {
		this.logger.log(`Loading all resources from development source: ${source}`, 'info');

		severitium.theme = await this._readExistingThemes();
		this.imageLinks = await this._fetchDevImageLinks(source);

		const stamp = Date.now();
		const corePromises = [
			this._fetchVariables(severitium, `${source}variables.json?t=${stamp}`),
			this._fetchCSS(severitium, `${source}style.release.min.css?t=${stamp}`),
			this._fetchJS(severitium, `${source}script.release.min.js?t=${stamp}`),
			this._fetchIcons(severitium, `${source}icons.release.min.css?t=${stamp}`),
		];

		const cachedDevImages = await Bridge.getValue('SeveritiumDevImages', {});
		const expectedKeys = this.getImageLinks().map(el => el.url);
		const cachedKeys = Object.keys(cachedDevImages || {});
		const hasCachedImages = expectedKeys.length === 0 || expectedKeys.every(key => cachedKeys.includes(key));

		let imagePromises = [];
		if (hasCachedImages && expectedKeys.length > 0) {
			severitium.images = cachedDevImages;
			this.logger.log('Reusing cached dev images', 'info');
		} else if (expectedKeys.length > 0) {
			imagePromises = this._createImagePromises(severitium);
		}

		const allPromises = [...corePromises, ...imagePromises];
		this.loadingScreen.setTotalModules(allPromises.length);

		const results = await Promise.allSettled(allPromises);
		this._logFailedPromises(results);

		const hasCriticalFailure = results.slice(0, 4).some(r => r.status === 'rejected');
		if (hasCriticalFailure) {
			this.logger.log('Critical dev resources failed to load', 'error');
			this.criticalError = true;
			return;
		}

		this._mergeDefaultVars(severitium);

		if (imagePromises.length > 0 && Object.keys(severitium.images).length > 0) {
			await Bridge.setValue('SeveritiumDevImages', severitium.images);
		}

		this.logger.log('Development resources loaded (production cache untouched)', 'success');
	}

	async _loadFromCache(severitium) {
		this.logger.log('Loading from cache', 'info');

		severitium.theme = await Bridge.getValue('SeveritiumThemes', { active: 'default', themes: {} });
		severitium.CSS = await Bridge.getValue('SeveritiumCSS', {});
		severitium.JS = await Bridge.getValue('SeveritiumJS', {});
		severitium.icons = await Bridge.getValue('SeveritiumIcons', {});
		severitium.images = await Bridge.getValue('SeveritiumImages', {});

		if (this._mergeDefaultVars(severitium)) {
			try {
				await Bridge.setValue('SeveritiumThemes', severitium.theme);
			} catch (error) {
				this.logger.log(`Failed to save merged themes: ${error}`, 'warn');
			}
		}

		const expectedKeys = this.getImageLinks().map(el => el.url);
		const cachedKeys = Object.keys(severitium.images);
		const keysMatch = expectedKeys.every(key => cachedKeys.includes(key));

		if (!keysMatch && this.imageLinks.length > 0) {
			this.logger.log('Cached image keys mismatch, reloading images...', 'warn');
			severitium.images = {};

			const imagePromises = this._createImagePromises(severitium);
			const results = await Promise.allSettled(imagePromises);
			this._logFailedPromises(results);

			await Bridge.setValue('SeveritiumImages', severitium.images);
		}
	}

	async _loadImagesOnly(severitium) {
		this.logger.log('Loading images only (season changed)', 'info');

		severitium.theme = await Bridge.getValue('SeveritiumThemes', { active: 'default', themes: {} });
		severitium.CSS = await Bridge.getValue('SeveritiumCSS', {});
		severitium.JS = await Bridge.getValue('SeveritiumJS', {});
		severitium.icons = await Bridge.getValue('SeveritiumIcons', {});

		const imagePromises = this._createImagePromises(severitium);
		this.loadingScreen.setTotalModules(imagePromises.length);

		const results = await Promise.allSettled(imagePromises);
		this._logFailedPromises(results);

		await Bridge.setValue('SeveritiumImages', severitium.images);
		await Bridge.setValue('SeveritiumSeason', this.season);
	}

	_requiresIcons() {
		if (CONFIG.DEVELOPMENT_SOURCE) return true;
		if (!this.version) return false;
		try {
			return compareVersions(this.version, '1.10.0') >= 0;
		} catch {
			return false;
		}
	}

	async _loadEverything(severitium) {		
		this.logger.log('Loading all resources (new version)', 'info');

		severitium.theme = await Bridge.getValue('SeveritiumThemes', { active: 'default', themes: {} });

		const promises = [];
		const BASE_CDN = CONFIG.getBaseCDN(this.version);

		promises.push(
			this._fetchVariables(severitium, `${BASE_CDN}/variables.json`),
			this._fetchCSS(severitium, `${BASE_CDN}/style.release.min.css`),
			this._fetchJS(severitium, `${BASE_CDN}/script.release.min.js`),
			this._fetchIcons(severitium, `${BASE_CDN}/icons.release.min.css`)
		);

		const imagePromises = this._createImagePromises(severitium);
		promises.push(...imagePromises);

		this.loadingScreen.setTotalModules(promises.length);

		const results = await Promise.allSettled(promises);
		this._logFailedPromises(results);

		const criticalCount = this._requiresIcons() ? 4 : 3;
		const hasCriticalFailure = results.slice(0, criticalCount).some(r => r.status === 'rejected');

		if (hasCriticalFailure) {
			this.logger.log('Critical resources failed to load, aborting cache update', 'error');
			this.criticalError = true;
			return;
		}
		
		if (this._canSendTelemetry()) {
			try {
				const clientId = await this.getClientId();
				this._track(clientId);
			} catch (e) {
				this.logger.log(`Tracking init failed: ${e}`, 'warn');
			}
		}

		this._mergeDefaultVars(severitium);

		await Bridge.setValue('SeveritiumThemes', severitium.theme);
		await Bridge.setValue('SeveritiumCSS', severitium.CSS);
		await Bridge.setValue('SeveritiumJS', severitium.JS);
		await Bridge.setValue('SeveritiumIcons', severitium.icons);
		await Bridge.setValue('SeveritiumImages', severitium.images);
		await Bridge.setValue('SeveritiumVersion', this.version);
		await Bridge.setValue('SeveritiumSeason', this.season);

		this.logger.log('All resources cached successfully', 'success');
	}

	async _fetchVariables(severitium, url) {
		try {
			const json = await Bridge.fetch(url, 'json');

			if (!severitium.theme.themes) severitium.theme.themes = {};

			if (json?.variables && typeof json.variables === 'object') {
				severitium.theme.themes.default = {
					id: 'default',
					name: 'Default',
					...(json.timestamp ? { timestamp: json.timestamp } : {}),
					variables: json.variables,
				};
			}

			this.loadingScreen?.updateProgress();
		} catch (error) {
			this.logger.log(`Failed to load variables: ${error}`, 'error');
			throw error;
		}
	}

	_assertNotHTML(content, url) {
		const trimmed = content.trimStart();
		if (trimmed.startsWith('<') || trimmed.startsWith('The page could not be found') || trimmed.includes('NOT_FOUND')) {
			throw new Error(`Received error page instead of resource: ${url}`);
		}
	}

	async _fetchCSS(severitium, url) {
		try {
			const css = await Bridge.fetch(url, 'text');
			this._assertNotHTML(css, url);
			severitium.CSS['main'] = css;
			this.loadingScreen?.updateProgress();
		} catch (error) {
			this.logger.log(`Failed to load CSS: ${error}`, 'error');
			throw error;
		}
	}

	async _fetchJS(severitium, url) {
		try {
			const js = await Bridge.fetch(url, 'text');
			this._assertNotHTML(js, url);
			severitium.JS['main'] = js;
			this.loadingScreen?.updateProgress();
		} catch (error) {
			this.logger.log(`Failed to load JS: ${error}`, 'error');
			throw error;
		}
	}

	async _fetchIcons(severitium, url) {
		try {
			const css = await Bridge.fetch(url, 'text');
			this._assertNotHTML(css, url);
			severitium.icons['main'] = css;
			this.loadingScreen?.updateProgress();
		} catch (error) {
			if (this._requiresIcons()) {
				this.logger.log(`Failed to load icons: ${error}`, 'error');
				throw error;
			}
			this.logger.log(`Optional icons unavailable for ${this.version}: ${error}`, 'warn');
			this.loadingScreen?.updateProgress();
		}
	}

	_createImagePromises(severitium) {
		return this.imageLinks.map(async ({ url }) => {
			const formatted = url.replace('SEASON_PLACEHOLDER', this.season) + `?v=${this.version}`;

			try {
				const img = await Bridge.fetch(formatted, 'base64');
				severitium.images[formatted] = img;
				this.loadingScreen?.updateProgress();
			} catch (error) {
				this.logger.log(`Failed to load image ${url}: ${error}`, 'warn');
				throw error;
			}
		});
	}

	_mergeDefaultVars(severitium) {
		const defaultVars = severitium.theme?.themes?.default?.variables;
		if (!defaultVars) return false;

		let changed = false;
		for (const id of Object.keys(severitium.theme.themes)) {
			if (id === 'default') continue;
			const theme = severitium.theme.themes[id];
			if (!theme?.variables) continue;
			for (const key of Object.keys(defaultVars)) {
				if (!(key in theme.variables)) {
					theme.variables[key] = defaultVars[key];
					changed = true;
				}
			}
		}
		return changed;
	}

	_logFailedPromises(results) {
		results.forEach((result, index) => {
			if (result.status === 'rejected') {
				this.logger.log(`Resource #${index} failed: ${result.reason}`, 'error');
			}
		});
	}
}
