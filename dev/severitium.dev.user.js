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

	function addBlackScreen() { const e = document.createElement("div"); e.style.position = "absolute", e.style.top = "0", e.style.left = "0", e.style.width = "100vw", e.style.height = "100vh", e.style.backgroundColor = "black", e.style.zIndex = "999999", e.style.pointerEvents = "none", e.style.overflow = "hidden", e.className = "severitium-black-screen", e.setAttribute("data-severitium", "black-screen"), document.body.appendChild(e) } function removeBlackScreen() { const e = document.querySelector('.severitium-black-screen[data-severitium="black-screen"]'); e && e.remove() } document.body ? addBlackScreen() : document.addEventListener("DOMContentLoaded", (() => { addBlackScreen() }));

	window.addEventListener('severitium:fetch', (event) => {
		const { id, url, format } = event.detail;

		GM_xmlhttpRequest({
			method: 'GET',
			url: url,
			responseType: format === 'base64' ? 'blob' : 'text',
			onload: (response) => {
				if (response.status >= 400) {
					window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
						detail: { id, error: `HTTP ${response.status}: ${url}` }
					}));
					return;
				}

				let data;

				try {
					if (format === 'json') {
						data = JSON.parse(response.responseText);
					} else if (format === 'base64') {
						const reader = new FileReader();
						reader.onloadend = () => {
							data = reader.result.split(',')[1];
							window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
								detail: { id, data }
							}));
						};
						reader.readAsDataURL(response.response);
						return;
					} else {
						data = response.responseText;
					}

					window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
						detail: { id, data }
					}));
				} catch (error) {
					window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
						detail: { id, error: error.message }
					}));
				}
			},
			onerror: (error) => {
				window.dispatchEvent(new CustomEvent('severitium:fetch:response', {
					detail: { id, error: error.message || 'Network error' }
				}));
			}
		});
	});

	window.addEventListener('severitium:store:get', (event) => {
		const { id, key, default: defaultValue } = event.detail;
		const value = GM_getValue(key, defaultValue);

		window.dispatchEvent(new CustomEvent('severitium:store:response', {
			detail: { id, value }
		}));
	});

	window.addEventListener('severitium:store:set', (event) => {
		const { key, value } = event.detail;
		GM_setValue(key, value);
	});

	window.addEventListener('severitium:open-tab', (event) => {
		const { url } = event.detail;
		GM_openInTab(url, { active: true });
	});

	window.addEventListener('severitium:update', (event) => {
		const { hash } = event.detail;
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
				if (document.body) {
					document.body.appendChild(script);
					removeBlackScreen();
				} else {
					document.addEventListener('DOMContentLoaded', () => {
						document.body.appendChild(script);
						removeBlackScreen();
					});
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
		}
	});
})();
