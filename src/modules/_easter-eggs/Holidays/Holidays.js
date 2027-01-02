import { carried, carry, onDispose, signal } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { _getHolidays } from '../../../utils/_getPeriod.js';
import { NEW_YEAR_PRESET } from './presets/newyear.js';

(() => {
	'use strict';

	const STORAGE_KEY = 'SeveritiumHolidayDecor';
	const EVENT_NAME = 'severitium:holiday-decor-change';

	const ROOT_ATTR = 'data-severitium-holiday';
	const SLOT_ATTR = 'data-severitium-slot';
	const ASSET_ATTR = 'data-severitium-asset';
	const EDGE_ATTR = 'data-severitium-edge';

	// Register holiday presets in priority order (future: Valentine, March8, Easter, Halloween)
	const PRESETS = [
		NEW_YEAR_PRESET,
	];

	const watchedSlots = new Set();
	let activePreset = null;
	let sessionAssets = new Map();

	function isDecorEnabled() {
		try {
			return window.localStorage?.getItem(STORAGE_KEY) !== 'false';
		} catch {
			return true;
		}
	}

	function getActivePreset() {
		if (!isDecorEnabled()) return null;

		const holidays = _getHolidays();
		if (!holidays.length) return null;

		return PRESETS.find(preset => holidays.includes(preset.id)) || null;
	}

	/** Picks one ornament per slot for the current session without repeating the same asset on adjacent slots. */
	function pickSessionAssets(preset) {
		const assetsBySlot = new Map();
		let previous = '';

		for (const slot of preset.slots) {
			if (!slot.assets?.length) continue;

			const pool = slot.assets.length > 1
				? slot.assets.filter(asset => asset !== previous)
				: slot.assets;

			const chosen = pool[Math.floor(Math.random() * pool.length)];
			assetsBySlot.set(slot.key, chosen);
			previous = chosen;
		}

		return assetsBySlot;
	}

	/** Creates a decorative <i> node so native and Severitium div/span/img descendant rules never match it. */
	function createNode(className, slotKey) {
		const node = document.createElement('i');
		node.className = `severitium-holiday ${className}`;
		node.setAttribute(SLOT_ATTR, slotKey);
		node.setAttribute('aria-hidden', 'true');
		return node;
	}

	function mountGarland(host, slot) {
		const garland = createNode('severitium-holiday-garland', slot.key);
		const channelCount = Number.isInteger(slot.channels) ? slot.channels : 0;

		for (let i = 1; i <= channelCount; i += 1) {
			const channel = document.createElement('i');
			channel.className = `severitium-holiday-garland-channel severitium-holiday-garland-channel-${i}`;
			garland.appendChild(channel);
		}

		host.appendChild(garland);
	}

	function mountOrnament(host, slot) {
		const asset = sessionAssets.get(slot.key) || slot.assets?.[0];
		if (!asset) return;

		const isPendant = slot.kind === 'pendant';
		const pos = slot.pos || (isPendant ? 'bottom-right' : 'top-left');

		const classes = [
			'severitium-holiday-ornament',
			isPendant ? 'severitium-holiday-pendant' : 'severitium-holiday-corner',
			`severitium-holiday-${pos}`,
		];

		if (slot.inset) classes.push('severitium-holiday-inset');
		if (slot.outset) classes.push('severitium-holiday-outset');
		if (slot.interactive) classes.push('severitium-holiday-interactive');

		const ornament = createNode(classes.join(' '), slot.key);
		ornament.setAttribute(ASSET_ATTR, asset);
		ornament.setAttribute(EDGE_ATTR, isPendant ? 'pendant' : 'top');

		const art = document.createElement('i');
		art.className = 'severitium-holiday-art';
		ornament.appendChild(art);

		host.appendChild(ornament);
	}

	function applySlot(host, slot) {
		if (!activePreset || !host?.isConnected) return;
		if (host.querySelector(`:scope > [${SLOT_ATTR}="${slot.key}"]`)) return;

		if (slot.kind === 'garland') {
			mountGarland(host, slot);
		} else {
			mountOrnament(host, slot);
		}
	}

	function clearDecor() {
		document.documentElement.removeAttribute(ROOT_ATTR);
		document.documentElement.style.removeProperty('--sv-holiday-garage-description-art');
		document.querySelectorAll(`[${SLOT_ATTR}]`).forEach(node => node.remove());
	}

	function registerWatchers(preset) {
		for (const slot of preset.slots) {
			const watchKey = `${preset.id}:${slot.key}`;
			if (watchedSlots.has(watchKey)) continue;
			watchedSlots.add(watchKey);

			watchElement(slot.selector, host => {
				if (activePreset?.id === preset.id) {
					applySlot(host, slot);
				}
			}, { attributeFilter: [] });
		}
	}

	function sync() {
		const next = getActivePreset();
		if (!next) {
			activePreset = null;
			sessionAssets = new Map();
			clearDecor();
			return;
		}

		const presetChanged = activePreset?.id !== next.id;
		activePreset = next;
		document.documentElement.setAttribute(ROOT_ATTR, next.attr);

		if (presetChanged) {
			document.querySelectorAll(`[${SLOT_ATTR}]`).forEach(node => node.remove());
			const saved = carried(`holidays:${next.id}`);
			sessionAssets = saved instanceof Map ? saved : pickSessionAssets(next);
			carry(`holidays:${next.id}`, sessionAssets);
		}

		const garageAsset = sessionAssets.get('garage-description');
		if (garageAsset) {
			document.documentElement.style.setProperty(
				'--sv-holiday-garage-description-art',
				`var(--severitium-holidays-${next.attr}-corner-top-${garageAsset}-icon)`
			);
		}

		registerWatchers(next);

		for (const slot of next.slots) {
			document.querySelectorAll(slot.selector).forEach(host => applySlot(host, slot));
		}
	}

	window.addEventListener(EVENT_NAME, sync, { signal });
	onDispose(clearDecor);
	sync();
})();
