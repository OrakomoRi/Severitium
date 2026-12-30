(function () {
	'use strict';

	const CLIENT_VERSION = '1.10.0+build66';

	const isLogging = false;
	const BOOT_CURTAIN_ID = 'severitium-boot-curtain';
	let bootCurtainDismissed = false;
	let bootCurtainTimer = 0;
	let bootCurtainObserver = null;

	function mountBootCurtain() {
		if (bootCurtainDismissed || document.getElementById(BOOT_CURTAIN_ID)) return true;
		const root = document.documentElement;
		if (!root) return false;
		const style = document.createElement('style');
		style.id = BOOT_CURTAIN_ID;
		style.textContent = 'html{background:#000!important}html::before{content:"";position:fixed;inset:0;background:#000;z-index:2147483647;pointer-events:none}';
		root.appendChild(style);
		return true;
	}

	function addBootCurtain() {
		if (mountBootCurtain() || bootCurtainObserver) return;
		bootCurtainObserver = new MutationObserver(() => {
			if (mountBootCurtain()) {
				bootCurtainObserver.disconnect();
				bootCurtainObserver = null;
			}
		});
		bootCurtainObserver.observe(document, { childList: true });
	}

	function removeBootCurtain() {
		if (bootCurtainDismissed) return;
		bootCurtainDismissed = true;
		if (bootCurtainObserver) {
			bootCurtainObserver.disconnect();
			bootCurtainObserver = null;
		}
		if (bootCurtainTimer) {
			clearTimeout(bootCurtainTimer);
			bootCurtainTimer = 0;
		}
		document.getElementById(BOOT_CURTAIN_ID)?.remove();
	}

	function bytesToBase64(bytes) {
		const chunkSize = 0x8000;
		const chunks = [];
		for (let i = 0; i < bytes.length; i += chunkSize) {
			chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize)));
		}
		return btoa(chunks.join(''));
	}

	addBootCurtain();
	document.addEventListener('severitium:ready', removeBootCurtain, { once: true });

	if (typeof modAPI === 'undefined') {
		console.error('[Severitium] No modAPI provided. This script requires TankiOnline ModLoader.');

		function showBlackScreenError() {
			removeBootCurtain();
			const screen = document.createElement('div');
			screen.style.cssText = 'position:fixed;inset:0;background:#000;z-index:2147483647;pointer-events:none;overflow:hidden;';
			screen.className = 'severitium-black-screen';
			screen.setAttribute('data-severitium', 'black-screen');
			const msg = document.createElement('p');
			msg.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);margin:0;color:#fff;font-family:sans-serif;font-size:1rem;text-align:center;line-height:1.6;pointer-events:none;';
			msg.textContent = 'Please update the VibeTO mod loader or restore default app.asar.';
			screen.appendChild(msg);
			document.body.appendChild(screen);
		}

		if (document.body) {
			showBlackScreenError();
		} else {
			document.addEventListener('DOMContentLoaded', showBlackScreenError, { once: true });
		}

		return;
	}

	const ALLOWED_FETCH_HOSTS = new Set([
		'severitium-builds.vercel.app',
		'orakomori.github.io',
		'severitium-builds-server.onrender.com',
		'cdn.statically.io',
		'raw.githubusercontent.com',
		'github.com',
		'cdn.jsdelivr.net'
	]);
	const ALLOWED_TAB_HOSTS = new Set([
		'github.com',
		'orakomori.github.io',
		'cdn.statically.io',
		'severitium-builds.vercel.app',
		'discord.gg',
		'discord.com'
	]);
	const COMMIT_HASH_RE = /^[0-9a-f]{7,40}$/i;

	function isAllowedUrl(rawUrl, allowedHosts) {
		try {
			const parsed = new URL(rawUrl);
			return parsed.protocol === 'https:' && allowedHosts.has(parsed.hostname.toLowerCase());
		} catch {
			return false;
		}
	}

	function isAllowedStoreKey(key) {
		return typeof key === 'string' && (key.startsWith('Severitium') || key === 'skippedVersion');
	}

	window.addEventListener('severitium:fetch', async (event) => {
		const { id, url, format } = event.detail || {};
		if (!id || typeof url !== 'string') return;

		if (!isAllowedUrl(url, ALLOWED_FETCH_HOSTS)) {
			window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
				detail: { id, error: `Blocked fetch URL: ${url}` }
			}));
			return;
		}

		try {
			const response = await modAPI.fetch(url);

			if (!response.ok) {
				throw new Error(`HTTP ${response.status}: ${url}`);
			}

			let data;
			if (format === 'json') {
				data = await response.json();
			} else if (format === 'base64') {
				const blob = await response.blob();
				const arrayBuffer = await blob.arrayBuffer();
				data = bytesToBase64(new Uint8Array(arrayBuffer));
			} else {
				data = await response.text();
			}

			window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
				detail: { id, data }
			}));
		} catch (error) {
			window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
				detail: { id, error: error?.message || String(error) }
			}));
		}
	});

	window.addEventListener('severitium:store:get', async (event) => {
		const { id, key, default: defaultValue } = event.detail || {};
		if (!id || typeof key !== 'string') return;

		if (!isAllowedStoreKey(key)) {
			window.dispatchEvent(new CustomEvent('severitium:store:response', {
				detail: { id, error: `Blocked storage key: ${key}` }
			}));
			return;
		}

		try {
			const value = await modAPI.getValue(key, defaultValue);

			window.dispatchEvent(new CustomEvent('severitium:store:response', {
				detail: { id, value }
			}));
		} catch (error) {
			window.dispatchEvent(new CustomEvent('severitium:store:response', {
				detail: { id, value: defaultValue }
			}));
		}
	});

	window.addEventListener('severitium:store:set', async (event) => {
		const { id, key, value } = event.detail || {};
		if (typeof key !== 'string') return;

		const ack = (error) => {
			if (!id) return;
			window.dispatchEvent(new CustomEvent('severitium:store:set:response', {
				detail: error ? { id, error } : { id }
			}));
		};

		if (!isAllowedStoreKey(key)) {
			ack(`Blocked storage key: ${key}`);
			return;
		}

		try {
			await modAPI.setValue(key, value);
		} catch (error) {
			console.error('[Severitium] Failed to save value:', key, error);
			ack(error?.message || String(error));
			return;
		}

		if (key === 'SeveritiumThemes') {
			try {
				localStorage.setItem(
					key,
					typeof value === 'string' ? value : JSON.stringify(value)
				);
			} catch (error) {
				console.warn('[Severitium] Failed to mirror themes in localStorage:', error);
			}
		}

		ack();
	});

	window.addEventListener('severitium:open-tab', (event) => {
		const { url } = event.detail || {};
		if (typeof url === 'string' && isAllowedUrl(url, ALLOWED_TAB_HOSTS)) {
			modAPI.openExternal(url);
		}
	});

	window.addEventListener('severitium:update', async (event) => {
		const { hash } = event.detail || {};
		if (typeof hash !== 'string' || !COMMIT_HASH_RE.test(hash)) return;
		const downloadUrl = `https://cdn.statically.io/gh/OrakomoRi/Severitium@${hash}/release/severitium.client.js`;
		try {
			const result = await modAPI.updateSelf(downloadUrl);
			if (result?.error) {
				console.error('[Severitium] Auto-update failed:', result.error);
				modAPI.openExternal('https://github.com/OrakomoRi/Severitium/releases');
			} else {
				modAPI.restart();
			}
		} catch (error) {
			console.error('[Severitium] Auto-update failed:', error);
			modAPI.openExternal('https://github.com/OrakomoRi/Severitium/releases');
		}
	});

	const LOADER_URL = 'https://severitium-builds.vercel.app/loader.min.js';

	Object.defineProperty(window, '__SEVERITIUM__', {
		value: Object.freeze({
			version: CLIENT_VERSION,
			bridgeAck: true
		}),
		writable: false,
		configurable: false
	});

	async function loadLoader() {
		let response;
		const loaderRequestUrl = `${LOADER_URL}?t=${Date.now()}`;

		try {
			if (!bootCurtainDismissed) {
				bootCurtainTimer = setTimeout(removeBootCurtain, 10000);
			}
			response = await modAPI.fetch(loaderRequestUrl);

			if (!response.ok && response.status !== 304) {
				throw new Error(`HTTP ${response.status}`);
			}

			const data = await response.text();

			const script = document.createElement('script');
			script.textContent = data;

			const mount = () => {
				document.body.appendChild(script);
				if (isLogging) {
					document.dispatchEvent(new Event('severitium:log'));
				}
				if (!bootCurtainDismissed) {
					if (bootCurtainTimer) clearTimeout(bootCurtainTimer);
					bootCurtainTimer = setTimeout(removeBootCurtain, 3500);
				}
			};

			if (document.body) {
				mount();
			} else {
				document.addEventListener('DOMContentLoaded', mount, { once: true });
			}

			console.log('[Severitium] Loader script loaded successfully');
		} catch (error) {
			console.error(`[Severitium] Failed to load loader script!\nError: ${error}\nStatus: ${response?.status ?? 'N/A'}\nLoader URL: ${loaderRequestUrl}`);
			removeBootCurtain();
		}
	}

	loadLoader();

	console.log('[Severitium] Client initialized for Electron');
})();
