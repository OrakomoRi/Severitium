// ==UserScript==

// @name			Severitium (development)
// @namespace		TankiOnline
// @version			0.0.0-development
// @description		Loads Severitium from a local dev server or branch channel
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
	const CHANNELS = 'https://severitium-builds.vercel.app/channels/';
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

	window.addEventListener('severitium:fetch', (event) => {
		const { id, url, format } = event.detail || {};
		if (!id || typeof url !== 'string') return;

		const respond = (detail) => {
			window.dispatchEvent(new CustomEvent('severitium:fetch:response', { detail }));
		};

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
		const value = GM_getValue(key, defaultValue);

		window.dispatchEvent(new CustomEvent('severitium:store:response', {
			detail: { id, value }
		}));
	});

	window.addEventListener('severitium:store:set', (event) => {
		const { key, value } = event.detail || {};
		if (typeof key !== 'string') return;
		GM_setValue(key, value);
	});

	window.addEventListener('severitium:open-tab', (event) => {
		const { url } = event.detail || {};
		if (typeof url === 'string') GM_openInTab(url, { active: true });
	});

	window.addEventListener('severitium:update', (event) => {
		const { hash } = event.detail || {};
		if (typeof hash !== 'string' || !hash) return;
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
		const branch = prompt('Branch name', 'dev');
		if (!branch) return;
		GM_setValue('SeveritiumDevSource', `${CHANNELS}${branch.replace(/[^A-Za-z0-9._-]/g, '-')}/`);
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
			hotReload
		}),
		writable: false,
		configurable: false
	});

	GM_xmlhttpRequest({
		method: 'GET',
		url: LOADER_URL,
		nocache: true,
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

				document.dispatchEvent(new Event('severitium:log'));
				console.log(`[Severitium] Development loader loaded from ${source}`);
			} else {
				console.error(`[Severitium] Failed to load the development loader! Status: ${response.status}\nLoader URL: ${LOADER_URL}`);
				removeBlackScreen();
			}
		},
		onerror: (error) => {
			console.error('[Severitium] Failed to load the development loader!', error);
			removeBlackScreen();
		},
		ontimeout: () => {
			console.error('[Severitium] Development loader request timed out!', LOADER_URL);
			removeBlackScreen();
		},
		onabort: () => {
			console.error('[Severitium] Development loader request aborted!', LOADER_URL);
			removeBlackScreen();
		}
	});
})();
