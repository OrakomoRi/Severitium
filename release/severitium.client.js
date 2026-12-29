(function () {
	'use strict';

	const CLIENT_VERSION = '1.10.0+build45';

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

	function bytesToBase64(bytes) {
		const chunkSize = 0x8000;
		const chunks = [];
		for (let i = 0; i < bytes.length; i += chunkSize) {
			chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize)));
		}
		return btoa(chunks.join(''));
	}

	if (document.body) {
		addBlackScreen();
	} else {
		document.addEventListener('DOMContentLoaded', addBlackScreen, { once: true });
	}

	if (typeof modAPI === 'undefined') {
		console.error('[Severitium] No modAPI provided. This script requires TankiOnline ModLoader.');

		function showBlackScreenError() {
			const screen = document.querySelector('.severitium-black-screen[data-severitium="black-screen"]');
			if (!screen) return;
			const msg = document.createElement('p');
			msg.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);margin:0;color:#fff;font-family:sans-serif;font-size:1rem;text-align:center;line-height:1.6;pointer-events:none;';
			msg.textContent = 'Please update the VibeTO mod loader or restore default app.asar.';
			screen.appendChild(msg);
		}

		if (document.body) {
			showBlackScreenError();
		} else {
			document.addEventListener('DOMContentLoaded', showBlackScreenError, { once: true });
		}

		return;
	}

	window.addEventListener('severitium:fetch', async (event) => {
		const { id, url, format } = event.detail || {};
		if (!id || typeof url !== 'string') return;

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
		const { key, value } = event.detail || {};
		if (typeof key !== 'string') return;

		try {
			await modAPI.setValue(key, value);
		} catch (error) {
			console.error('[Severitium] Failed to save value:', key, error);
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
	});

	window.addEventListener('severitium:open-tab', (event) => {
		const { url } = event.detail || {};
		if (typeof url === 'string') modAPI.openExternal(url);
	});

	window.addEventListener('severitium:update', async (event) => {
		const { hash } = event.detail || {};
		if (typeof hash !== 'string' || !hash) return;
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
			version: CLIENT_VERSION
		}),
		writable: false,
		configurable: false
	});

	async function loadLoader() {
		let response;
		const loaderRequestUrl = `${LOADER_URL}?t=${Date.now()}`;

		try {
			response = await modAPI.fetch(loaderRequestUrl);

			if (!response.ok && response.status !== 304) {
				throw new Error(`HTTP ${response.status}`);
			}

			const data = await response.text();

			const script = document.createElement('script');
			script.textContent = data;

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

			console.log('[Severitium] Loader script loaded successfully');
		} catch (error) {
			console.error(`[Severitium] Failed to load loader script!\nError: ${error}\nStatus: ${response?.status ?? 'N/A'}\nLoader URL: ${loaderRequestUrl}`);
			removeBlackScreen();
		}
	}

	loadLoader();

	console.log('[Severitium] Client initialized for Electron');
})();
