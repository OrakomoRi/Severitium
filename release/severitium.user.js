// ==UserScript==

// @name			Severitium
// @namespace		TankiOnline
// @version			1.10.0+build67
// @description		Custom theme for Tanki Online
// @author			OrakomoRi

// @icon			https://i.imgur.com/8MoASmv.png

// @match			https://*.tankionline.com/play/*
// @include			https://*test*.tankionline.com/*

// @downloadURL		none
// @updateURL		none

// @connect			orakomori.github.io
// @connect			raw.githubusercontent.com
// @connect			github.com
// @connect			cdn.jsdelivr.net
// @connect			cdn.statically.io
// @connect			severitium-builds.vercel.app
// @connect			severitium-builds-server.onrender.com

// @run-at			document-start
// @grant			unsafeWindow
// @grant			GM_xmlhttpRequest
// @grant			GM_getValue
// @grant			GM_setValue
// @grant			GM_openInTab

// ==/UserScript==

(function () {
	'use strict';

	const isLogging = false;
	const BOOT_CURTAIN_ID = 'severitium-boot-curtain';
	let bootCurtainDismissed = false;
	let bootCurtainTimer = 0;
	let bootCurtainObserver = null;

	function hasLoadingScreen() {
		return Boolean(document.querySelector('.Severitium--loading-screen'));
	}

	function mountBootCurtain() {
		if (bootCurtainDismissed) return true;
		if (hasLoadingScreen()) {
			removeBootCurtain();
			return true;
		}
		if (document.getElementById(BOOT_CURTAIN_ID)) return true;
		const root = document.documentElement;
		if (!root) return false;
		const style = document.createElement('style');
		style.id = BOOT_CURTAIN_ID;
		style.textContent = 'html{background:#000!important}html::before{content:"";position:fixed;inset:0;background:#000;z-index:7999;pointer-events:none}';
		root.appendChild(style);
		return true;
	}

	function addBootCurtain() {
		mountBootCurtain();
		if (bootCurtainDismissed || bootCurtainObserver) return;
		bootCurtainObserver = new MutationObserver(() => {
			if (hasLoadingScreen()) {
				removeBootCurtain();
				return;
			}
			mountBootCurtain();
		});
		bootCurtainObserver.observe(document, { childList: true, subtree: true });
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

	addBootCurtain();
	document.addEventListener('severitium:ready', removeBootCurtain, { once: true });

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

	window.addEventListener('severitium:fetch', (event) => {
		const { id, url, format } = event.detail || {};
		if (!id || typeof url !== 'string') return;

		const respond = (detail) => {
			window.dispatchEvent(new CustomEvent('severitium:fetch:response', { detail }));
		};

		if (!isAllowedUrl(url, ALLOWED_FETCH_HOSTS)) {
			respond({ id, error: `Blocked fetch URL: ${url}` });
			return;
		}

		GM_xmlhttpRequest({
			method: 'GET',
			url: url,
			timeout: 15000,
			responseType: format === 'base64' ? 'blob' : 'text',
			onload: (response) => {
				if (response.status < 200 || response.status >= 400) {
					respond({ id, error: `HTTP ${response.status}: ${url}` });
					return;
				}

				try {
					if (format === 'json') {
						respond({ id, data: JSON.parse(response.responseText) });
					} else if (format === 'base64') {
						const reader = new FileReader();
						reader.onload = () => {
							if (typeof reader.result !== 'string') {
								respond({ id, error: `Failed to encode response: ${url}` });
								return;
							}
							respond({ id, data: reader.result.split(',')[1] || '' });
						};
						reader.onerror = () => {
							respond({ id, error: reader.error?.message || `FileReader error: ${url}` });
						};
						reader.onabort = () => {
							respond({ id, error: `FileReader aborted: ${url}` });
						};
						reader.readAsDataURL(response.response);
					} else {
						respond({ id, data: response.responseText });
					}
				} catch (error) {
					respond({ id, error: error?.message || String(error) });
				}
			},
			onerror: (error) => {
				respond({ id, error: error?.message || 'Network error' });
			},
			ontimeout: () => {
				respond({ id, error: `Request timeout: ${url}` });
			},
			onabort: () => {
				respond({ id, error: `Request aborted: ${url}` });
			}
		});
	});

	window.addEventListener('severitium:store:get', (event) => {
		const { id, key, default: defaultValue } = event.detail || {};
		if (!id || typeof key !== 'string') return;

		if (!isAllowedStoreKey(key)) {
			window.dispatchEvent(new CustomEvent('severitium:store:response', {
				detail: { id, error: `Blocked storage key: ${key}` }
			}));
			return;
		}

		try {
			const value = GM_getValue(key, defaultValue);
			window.dispatchEvent(new CustomEvent('severitium:store:response', {
				detail: { id, value }
			}));
		} catch (error) {
			window.dispatchEvent(new CustomEvent('severitium:store:response', {
				detail: { id, error: error?.message || String(error) }
			}));
		}
	});

	window.addEventListener('severitium:store:set', (event) => {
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
			GM_setValue(key, value);
			ack();
		} catch (error) {
			ack(error?.message || String(error));
		}
	});

	window.addEventListener('severitium:open-tab', (event) => {
		const { url } = event.detail || {};
		if (typeof url === 'string' && isAllowedUrl(url, ALLOWED_TAB_HOSTS)) {
			GM_openInTab(url, { active: true });
		}
	});

	window.addEventListener('severitium:update', (event) => {
		const { hash } = event.detail || {};
		if (typeof hash !== 'string' || !COMMIT_HASH_RE.test(hash)) return;
		const updateUrl = `https://cdn.statically.io/gh/OrakomoRi/Severitium@${hash}/release/severitium.user.js`;
		GM_openInTab(updateUrl, { active: true });
	});

	const SCRIPT_VERSION = GM_info?.script?.version || '';
	const STABLE_SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
	const STABLE_BASE = SCRIPT_VERSION.match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)/)?.[0] || '';
	const IS_PRERELEASE = Boolean(SCRIPT_VERSION && STABLE_BASE && !STABLE_SEMVER_RE.test(SCRIPT_VERSION));
	const LOADER_STAMP = Date.now();
	const ROOT_LOADER_URL = `https://severitium-builds.vercel.app/loader.min.js?v=${encodeURIComponent(SCRIPT_VERSION)}&t=${LOADER_STAMP}`;
	const LOADER_URLS = IS_PRERELEASE
		? [
			`https://severitium-builds.vercel.app/versions/${STABLE_BASE}/${SCRIPT_VERSION}/loader.min.js?t=${LOADER_STAMP}`,
			ROOT_LOADER_URL
		]
		: [ROOT_LOADER_URL];

	Object.defineProperty(unsafeWindow, '__SEVERITIUM__', {
		value: Object.freeze({
			version: SCRIPT_VERSION || null,
			bridgeAck: true
		}),
		writable: false,
		configurable: false
	});

	function isValidScriptResponse(status, text) {
		if (status !== 200 && status !== 304) return false;
		if (typeof text !== 'string') return false;
		const trimmed = text.trimStart();
		return trimmed.length > 0 && !trimmed.startsWith('<');
	}

	function loadLoader(index = 0) {
		const url = LOADER_URLS[index];
		if (!url) {
			removeBootCurtain();
			return;
		}

		const tryNext = (reason) => {
			if (index + 1 < LOADER_URLS.length) {
				loadLoader(index + 1);
				return;
			}
			console.error(reason);
			removeBootCurtain();
		};

		GM_xmlhttpRequest({
			method: 'GET',
			url,
			nocache: !0,
			timeout: 10000,
			onload: (response) => {
				if (isValidScriptResponse(response.status, response.responseText)) {
					const script = document.createElement('script');
					script.textContent = response.responseText;
					const mount = () => {
						document.body.appendChild(script);
						if (isLogging) {
							document.dispatchEvent(new Event('severitium:log'));
						}
						if (!bootCurtainDismissed) {
							bootCurtainTimer = setTimeout(removeBootCurtain, 3500);
						}
					};
					if (document.body) {
						mount();
					} else {
						document.addEventListener('DOMContentLoaded', mount, { once: true });
					}

					console.log('[Severitium] Loader script loaded successfully!');
				} else {
					tryNext(`[Severitium] Failed to load loader script! Status: ${response.status}\nLoader URL: ${url}`);
				}
			},
			onerror: (error) => {
				tryNext(`[Severitium] Failed to check loader script! Error: ${error?.message || error}\nLoader URL: ${url}`);
			},
			ontimeout: () => {
				tryNext(`[Severitium] Loader script request timed out! ${url}`);
			},
			onabort: () => {
				tryNext(`[Severitium] Loader script request aborted! ${url}`);
			}
		});
	}

	loadLoader();
})();
