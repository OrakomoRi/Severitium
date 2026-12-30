// ==UserScript==

// @name			Severitium (development)
// @namespace		TankiOnline
// @version			0.0.0-development
// @description		Loads Severitium from a local dev server
// @author			OrakomoRi

// @icon			https://i.imgur.com/8MoASmv.png

// @match			https://*.tankionline.com/play/*
// @include			https://*test*.tankionline.com/*

// @downloadURL		none
// @updateURL		none

// @connect			localhost
// @connect			127.0.0.1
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
// @grant			GM_registerMenuCommand

// ==/UserScript==

(function () {
	'use strict';

	const LOCAL_SOURCE = 'http://localhost:4174/';
	const CHANNELS_BASE = 'https://severitium-builds.vercel.app/channels/';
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
		'localhost',
		'127.0.0.1',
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
	const PROTECTED_DEV_KEYS = new Set([
		'SeveritiumDevSource',
		'SeveritiumDevHotReload'
	]);
	const COMMIT_HASH_RE = /^[0-9a-f]{7,40}$/i;

	function isAllowedFetchUrl(rawUrl) {
		try {
			const parsed = new URL(rawUrl);
			const host = parsed.hostname.toLowerCase();
			if (!ALLOWED_FETCH_HOSTS.has(host)) return false;
			if (host === 'localhost' || host === '127.0.0.1') {
				return parsed.protocol === 'http:' || parsed.protocol === 'https:';
			}
			return parsed.protocol === 'https:';
		} catch {
			return false;
		}
	}

	function isAllowedTabUrl(rawUrl) {
		try {
			const parsed = new URL(rawUrl);
			return parsed.protocol === 'https:' && ALLOWED_TAB_HOSTS.has(parsed.hostname.toLowerCase());
		} catch {
			return false;
		}
	}

	function isAllowedStoreKey(key, write = false) {
		if (typeof key !== 'string') return false;
		if (write && PROTECTED_DEV_KEYS.has(key)) return false;
		return key.startsWith('Severitium') || key === 'skippedVersion';
	}

	window.addEventListener('severitium:fetch', (event) => {
		const { id, url, format } = event.detail || {};
		if (!id || typeof url !== 'string') return;

		const respond = (detail) => {
			window.dispatchEvent(new CustomEvent('severitium:fetch:response', { detail }));
		};

		if (!isAllowedFetchUrl(url)) {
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

		if (!isAllowedStoreKey(key, false)) {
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

		if (!isAllowedStoreKey(key, true)) {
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
		if (typeof url === 'string' && isAllowedTabUrl(url)) {
			GM_openInTab(url, { active: true });
		}
	});

	window.addEventListener('severitium:update', (event) => {
		const { hash } = event.detail || {};
		if (typeof hash !== 'string' || !COMMIT_HASH_RE.test(hash)) return;
		const updateUrl = `https://cdn.statically.io/gh/OrakomoRi/Severitium@${hash}/release/severitium.user.js`;
		GM_openInTab(updateUrl, { active: true });
	});

	const source = GM_getValue('SeveritiumDevSource', LOCAL_SOURCE);
	const hotReload = GM_getValue('SeveritiumDevHotReload', true);

	GM_registerMenuCommand(`Source: ${source}`, () => {});

	GM_registerMenuCommand('Use local build', () => {
		GM_setValue('SeveritiumDevSource', LOCAL_SOURCE);
		location.reload();
	});

	GM_registerMenuCommand('Use branch channel…', () => {
		const branch = prompt('Branch name (e.g. v2)', 'v2');
		if (!branch) return;
		const safe = branch.trim().replace(/[^A-Za-z0-9._-]/g, '-').replace(/^-+|-+$/g, '');
		if (!safe) return;
		GM_setValue('SeveritiumDevSource', `${CHANNELS_BASE}${safe}/`);
		location.reload();
	});

	GM_registerMenuCommand(`Hot-reload: ${hotReload ? 'ON' : 'OFF'}`, () => {
		GM_setValue('SeveritiumDevHotReload', !hotReload);
		location.reload();
	});

	const LOADER_URL = `${source}loader.min.js?t=${Date.now()}`;

	Object.defineProperty(unsafeWindow, '__SEVERITIUM__', {
		value: Object.freeze({
			version: GM_info?.script?.version || null,
			source,
			hotReload,
			bridgeAck: true
		}),
		writable: false,
		configurable: false
	});

	GM_xmlhttpRequest({
		method: 'GET',
		url: LOADER_URL,
		nocache: true,
		timeout: 10000,
		onload: (response) => {
			if (response.status === 200 || response.status === 304) {
				const script = document.createElement('script');
				script.textContent = response.responseText;
				const mount = () => {
					document.body.appendChild(script);
					document.dispatchEvent(new Event('severitium:log'));
					if (!bootCurtainDismissed) {
						bootCurtainTimer = setTimeout(removeBootCurtain, 3500);
					}
				};
				if (document.body) {
					mount();
				} else {
					document.addEventListener('DOMContentLoaded', mount, { once: true });
				}

				console.log(`[Severitium] Development loader loaded from ${source}`);
			} else {
				console.error(`[Severitium] Failed to load the development loader! Status: ${response.status}\nLoader URL: ${LOADER_URL}`);
				removeBootCurtain();
			}
		},
		onerror: (error) => {
			console.error('[Severitium] Failed to load the development loader!', error);
			removeBootCurtain();
		},
		ontimeout: () => {
			console.error('[Severitium] Development loader request timed out!', LOADER_URL);
			removeBootCurtain();
		},
		onabort: () => {
			console.error('[Severitium] Development loader request aborted!', LOADER_URL);
			removeBootCurtain();
		}
	});
})();
