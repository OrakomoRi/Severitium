// Platform-independent libraries
import './libs/loader/**/*.js';

// Core modules
import { Bridge } from './core/Bridge.js';
import { DevHotReload } from './core/DevHotReload.js';
import { DevRuntime } from './core/DevRuntime.js';
import { Logger } from './core/Logger.js';
import { ResourceLoader } from './core/ResourceLoader.js';
import { SeveritiumInjector } from './core/SeveritiumInjector.js';
import { UpdateChecker } from './core/UpdateChecker.js';

// Utilities
import { _getPeriod } from './utils/_getPeriod.js';

// Configuration
import { CONFIG } from './config/config.js';

(async () => {
	Bridge.init();

	const logger = new Logger(CONFIG.SCRIPT_NAME);

	document.addEventListener('severitium:log', () => {
		logger.enableLogging();
	});

	if (CONFIG.DEVELOPMENT_SOURCE) {
		logger.enableLogging();
	}

	const currentSeason = _getPeriod();
	let hotReload = null;
	const devRuntime = (__SEVERITIUM_DEV_HMR__ && CONFIG.HOT_RELOAD_ENABLED) ? new DevRuntime() : null;
	const resourceLoader = new ResourceLoader(CONFIG.SCRIPT_VERSION, currentSeason, logger);

	try {
		let initialManifest = null;
		if (__SEVERITIUM_DEV_HMR__ && CONFIG.HOT_RELOAD_ENABLED && CONFIG.DEVELOPMENT_SOURCE) {
			const devBase = CONFIG.DEVELOPMENT_SOURCE.endsWith('/') ? CONFIG.DEVELOPMENT_SOURCE : `${CONFIG.DEVELOPMENT_SOURCE}/`;
			initialManifest = await Bridge.fetch(`${devBase}__dev-manifest.json?t=${Date.now()}`, 'json', 3000).catch(() => null);
		}

		const severitium = await resourceLoader.load();

		const injector = new SeveritiumInjector(severitium, currentSeason);
		injector.updateSeveritium(severitium);

		if (severitium.theme) localStorage.setItem('SeveritiumThemes', JSON.stringify(severitium.theme));

		if (severitium.CSS['main']) injector.applyCSS('main');
		if (severitium.icons['main']) injector.applyIcons('main');
		if (severitium.theme) injector.applyTheme();
		let initialSwapResult = null;
		if (severitium.JS['main']) {
			if (devRuntime) {
				initialSwapResult = devRuntime.swap(severitium.JS['main']);
				if (initialSwapResult.error) {
					logger.log(`[DevRuntime] Initial module load error: ${initialSwapResult.error}`, 'error');
				}
			} else {
				injector.applyJS('main');
			}
		}

		const imageLinks = resourceLoader.getImageLinks();
		const validImages = imageLinks.filter(el => severitium.images[el.url]);

		if (validImages.length > 0) {
			injector.applyImages(validImages, currentSeason);
		} else {
			logger.log('No valid images to apply', 'warn');
		}

		if (__SEVERITIUM_DEV_HMR__ && CONFIG.HOT_RELOAD_ENABLED) {
			hotReload = new DevHotReload(
				CONFIG.DEVELOPMENT_SOURCE,
				severitium,
				injector,
				logger,
				700,
				devRuntime,
				initialManifest,
				initialSwapResult
			);
			hotReload.start();
		}

		logger.log('Severitium initialized successfully', 'success');
	} catch (error) {
		logger.log(`Fatal error: ${error}`, 'error');
	} finally {
		resourceLoader.hideLoadingScreen();
		document.dispatchEvent(new Event('severitium:ready'));
	}

	if (CONFIG.UPDATE_CHECK_ENABLED && !CONFIG.DEVELOPMENT_SOURCE) {
		const updateChecker = new UpdateChecker(logger);
		updateChecker.check().catch(err =>
			logger.log(`Update check failed: ${err}`, 'warn')
		);
	}

	window.Severitium = {
		hotReload,
		reloadResources: async () => {
			if (CONFIG.DEVELOPMENT_SOURCE) {
				location.reload();
				return;
			}
			await Bridge.setValue('SeveritiumVersion', '');
			location.reload();
		}
	};

	window.addEventListener('theme:savethemes', async () => {
		const data = localStorage.getItem('SeveritiumThemes');
		if (!data) return;
		try {
			await Bridge.setValue('SeveritiumThemes', JSON.parse(data));
			logger.log('Themes saved', 'info');
		} catch (error) {
			logger.log(`Failed to save themes: ${error}`, 'error');
		}
	});

	window.addEventListener('severitium:telemetry-change', async (event) => {
		const enabled = event.detail?.enabled !== false;
		try {
			await Bridge.setValue('SeveritiumTelemetryEnabled', enabled);
			logger.log(`Telemetry ${enabled ? 'enabled' : 'disabled'}`, 'info');
		} catch (error) {
			logger.log(`Failed to save telemetry setting: ${error}`, 'error');
		}
	});
})();
