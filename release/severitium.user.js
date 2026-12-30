// ==UserScript==

// @name			Severitium
// @namespace		TankiOnline
// @version			1.10.0+build47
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
	let blackScreenDismissed = false;

	function addBlackScreen() {
		if (blackScreenDismissed || !document.body) return;
		if (document.querySelector('.severitium-black-screen[data-severitium="black-screen"]')) return;
		const e = document.createElement('div');
		e.style.position = 'absolute';
		e.style.top = '0';
		e.style.left = '0';
		e.style.width = '100vw';
		e.style.height = '100vh';
		e.style.backgroundColor = 'black';
		e.style.zIndex = '999999';
		e.style.pointerEvents = 'none';
		e.style.overflow = 'hidden';
		e.className = 'severitium-black-screen';
		e.setAttribute('data-severitium', 'black-screen');
		document.body.appendChild(e);
	}

	function removeBlackScreen() {
		blackScreenDismissed = true;
		const e = document.querySelector('.severitium-black-screen[data-severitium="black-screen"]');
		if (e) e.remove();
	}

	if (document.body) {
		addBlackScreen();
	} else {
		document.addEventListener('DOMContentLoaded', addBlackScreen, { once: true });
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
			responseType: format === 'base64' ? 'blob' : 'text',
			onload: (response) => {
				if (response.status >= 400) {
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

		const value = GM_getValue(key, defaultValue);

		window.dispatchEvent(new CustomEvent('severitium:store:response', {
			detail: { id, value }
		}));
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

	const LOADER_URL = 'https://severitium-builds.vercel.app/loader.min.js';

	Object.defineProperty(unsafeWindow, '__SEVERITIUM__', {
		value: Object.freeze({
			version: GM_info?.script?.version || null,
			bridgeAck: true
		}),
		writable: false,
		configurable: false
	});

	GM_xmlhttpRequest({
		method: 'GET',
		url: LOADER_URL,
		nocache: !0,
		onload: (response) => {
			if (response.status === 200 || response.status === 304) {
				const script = document.createElement('script');
				script.textContent = response.responseText;
				const mount = () => {
					document.body.appendChild(script);
					removeBlackScreen();
				};
				if (document.body) {
					mount();
				} else {
					document.addEventListener('DOMContentLoaded', mount, { once: true });
				}

				if (isLogging) {
					document.dispatchEvent(new Event('severitium:log'));
				}

				console.log('[Severitium] Loader script loaded successfully!');
			} else {
				console.error(`[Severitium] Failed to load loader script! Status: ${response.status}\nLoader URL: ${LOADER_URL}`);
				removeBlackScreen();
			}
		},
		onerror: (error) => {
			console.error('[Severitium] Failed to check loader script!', 'Error:', error);
			removeBlackScreen();
		},
		ontimeout: () => {
			console.error('[Severitium] Loader script request timed out!', LOADER_URL);
			removeBlackScreen();
		},
		onabort: () => {
			console.error('[Severitium] Loader script request aborted!', LOADER_URL);
			removeBlackScreen();
		}
	});
})();
