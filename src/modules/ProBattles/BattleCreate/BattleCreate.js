import { continuousClearInlineStyle } from '../../../libs/modules/InlineStyleRemover/InlineStyleRemover.js';
import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const MODE_CARD_SELECTOR = '.BattleCreateComponentStyle-scrollBattlePick .blockCard';
	const FORMAT_COUNT_SELECTOR = '.FormatsSectionComponentStyle-numberBattles';
	const FORMAT_IMAGE_SELECTOR = '.BattleCreateComponentStyle-scrollBattlePick .FormatsSectionComponentStyle-card > .-backgroundImage';
	const THEME_ITEM_SELECTOR = '.BattleCreateComponentStyle-mainContainer > div:first-child > div > div > div:nth-child(n + 3)';
	const THEME_ICON_SELECTOR = `${THEME_ITEM_SELECTOR} > .-maskImageContain`;
	const OPTION_ROW_SELECTOR = '.BattleOptionsComponentStyle-rightBlock .BattleOptionsSectionComponentStyle-checkBoxSettingsCreateBattle';
	const OPTION_ICON_SELECTOR = `${OPTION_ROW_SELECTOR} .-maskImageContain`;

	const URL_RE = /url\((['"]?)([^)'"]+)\1\)/;
	const SIMPLE_CLASS_RE = /^\.([\w-]+)(?:\.\1)*$/;
	const TRANSIENT_SELECTOR_RE = /::|:(?:hover|active|focus|focus-visible|focus-within|before|after)\b/i;
	const formatUrlCache = new Map();
	const loadedFormatUrls = new Set();
	const pendingFormatElements = new Map();

	const THEME_ITEM_STATE_MAP = new Map([
		['rgba(118, 255, 51, 0.25)', 'selected'],
		['rgba(118, 255, 51, 0.1)', 'selected-inactive'],
	]);

	const THEME_ICON_STATE_MAP = new Map([
		['rgb(118, 255, 51)', 'selected'],
		['rgb(191, 213, 255)', 'available'],
		['rgba(191, 213, 255, 0.5)', 'inactive'],
	]);

	const modeSelectedWatcher = createRuleWatcher({
		values: ['rgba(118, 255, 51, 0.15)'],
		properties: ['background-color'],
	});

	const formatEmptyWatcher = createRuleWatcher({
		values: ['rgba(255, 255, 255, 0.25)'],
		properties: ['background-color'],
	});

	const formatBgWatcher = createRuleWatcher({
		values: ['battle_pick', 'rgb(0, 25, 38)', 'rgb(0, 26, 39)'],
		properties: ['background', 'background-image'],
	});

	const themeItemWatcher = createRuleWatcher({
		values: [...THEME_ITEM_STATE_MAP.keys()],
		properties: ['background-color'],
	});

	const themeIconWatcher = createRuleWatcher({
		values: [...THEME_ICON_STATE_MAP.keys()],
		properties: ['background-color'],
	});

	const privateOptionWatcher = createRuleWatcher({
		values: ['privateIcon'],
		properties: ['mask-image', '-webkit-mask-image'],
	});

	function setAttrIfChanged(el, name, value) {
		if (el.getAttribute(name) !== value) {
			el.setAttribute(name, value);
		}
	}

	function matchesRuleSelector(el, selectorText) {
		const simpleMatch = selectorText.match(SIMPLE_CLASS_RE);
		if (simpleMatch) return el.classList.contains(simpleMatch[1]);
		try {
			return el.matches(selectorText);
		} catch (e) {
			return false;
		}
	}

	function extractFormatUrl(el) {
		const inlineBg = el.style.backgroundImage || el.style.background;
		if (inlineBg) {
			const inlineMatch = inlineBg.match(URL_RE);
			if (inlineMatch) return { cssUrl: inlineMatch[0], rawUrl: inlineMatch[2] };
		}

		const cacheKey = el.className;
		if (cacheKey) {
			const cached = formatUrlCache.get(cacheKey);
			if (cached) return cached;
		}

		for (const sheet of document.styleSheets) {
			if (sheet.ownerNode?.getAttribute?.('data-resource')?.startsWith('Severitium')) continue;
			let rules;
			try {
				rules = sheet.cssRules;
			} catch (e) {
				continue;
			}
			for (const rule of rules) {
				if (!rule.selectorText || !rule.style) continue;
				if (TRANSIENT_SELECTOR_RE.test(rule.selectorText)) continue;
				const bg = rule.style.getPropertyValue('background-image') || rule.style.getPropertyValue('background');
				if (!bg || !bg.includes('url(')) continue;
				if (!matchesRuleSelector(el, rule.selectorText)) continue;
				const match = bg.match(URL_RE);
				if (match) {
					const entry = { cssUrl: match[0], rawUrl: match[2] };
					if (cacheKey) formatUrlCache.set(cacheKey, entry);
					return entry;
				}
			}
		}
		return null;
	}

	function onFormatRuleInserted(el) {
		if (el.className) formatUrlCache.delete(el.className);
		syncFormatImage(el);
	}

	function markFormatUrlLoaded(rawUrl) {
		loadedFormatUrls.add(rawUrl);
		const waiting = pendingFormatElements.get(rawUrl);
		if (!waiting) return;
		pendingFormatElements.delete(rawUrl);
		for (const el of waiting) {
			if (el.isConnected) setAttrIfChanged(el, 'data-loaded', 'true');
		}
	}

	function syncFormatImage(el) {
		const info = extractFormatUrl(el);
		if (!info) return;

		if (el.style.getPropertyValue('--sv-format-image') !== info.cssUrl) {
			el.style.setProperty('--sv-format-image', info.cssUrl);
		}

		if (loadedFormatUrls.has(info.rawUrl)) {
			setAttrIfChanged(el, 'data-loaded', 'true');
			return;
		}

		let waiting = pendingFormatElements.get(info.rawUrl);
		if (!waiting) {
			waiting = new Set();
			pendingFormatElements.set(info.rawUrl, waiting);

			const img = new Image();
			img.onload = () => markFormatUrlLoaded(info.rawUrl);
			img.onerror = () => pendingFormatElements.delete(info.rawUrl);
			img.src = info.rawUrl;
			if (img.complete && img.naturalWidth > 0) {
				waiting.add(el);
				markFormatUrlLoaded(info.rawUrl);
				return;
			}
		}
		waiting.add(el);
	}

	function tagModeCard(card) {
		setAttrIfChanged(card, 'data-selected', modeSelectedWatcher.resolveElement(card) ? 'true' : '');
	}

	function tagFormatCount(badge) {
		setAttrIfChanged(badge, 'data-empty', formatEmptyWatcher.resolveElement(badge) ? 'true' : '');
	}

	function tagThemeItem(item) {
		const itemRaw = themeItemWatcher.resolveElement(item);
		if (itemRaw) {
			setAttrIfChanged(item, 'data-state', THEME_ITEM_STATE_MAP.get(itemRaw));
			return;
		}
		const icon = item.querySelector(':scope > .-maskImageContain');
		const iconRaw = icon ? themeIconWatcher.resolveElement(icon) : '';
		setAttrIfChanged(item, 'data-state', iconRaw ? THEME_ICON_STATE_MAP.get(iconRaw) : '');
	}

	function tagThemeFromIcon(icon) {
		const item = icon.parentElement;
		if (item && item.matches(THEME_ITEM_SELECTOR)) {
			tagThemeItem(item);
		}
	}

	function tagOptionRow(row) {
		const icon = row.querySelector('.-maskImageContain');
		const isPrivate = icon ? Boolean(privateOptionWatcher.resolveElement(icon)) : false;
		setAttrIfChanged(row, 'data-option', isPrivate ? 'private' : '');
	}

	function tagOptionFromIcon(icon) {
		const row = icon.closest(OPTION_ROW_SELECTOR);
		if (row) tagOptionRow(row);
	}

	// Remove inline green/white color from map card titles so CSS controls selected/unselected states
	continuousClearInlineStyle('.BattleCreateComponentStyle-scrollBattlePick .MapCardComponentStyle-message > span', ['color']);

	bindInsert(modeSelectedWatcher, MODE_CARD_SELECTOR, tagModeCard);
	bindInsert(formatEmptyWatcher, FORMAT_COUNT_SELECTOR, tagFormatCount);
	bindInsert(formatBgWatcher, FORMAT_IMAGE_SELECTOR, onFormatRuleInserted);
	bindInsert(themeItemWatcher, THEME_ITEM_SELECTOR, tagThemeItem);
	bindInsert(themeIconWatcher, THEME_ICON_SELECTOR, tagThemeFromIcon);
	bindInsert(privateOptionWatcher, OPTION_ICON_SELECTOR, tagOptionFromIcon);

	watchElement(MODE_CARD_SELECTOR, tagModeCard);
	watchElement(FORMAT_COUNT_SELECTOR, tagFormatCount);
	watchElement(FORMAT_IMAGE_SELECTOR, syncFormatImage);
	watchElement(THEME_ITEM_SELECTOR, tagThemeItem);
	watchElement(THEME_ICON_SELECTOR, tagThemeFromIcon);
	watchElement(OPTION_ROW_SELECTOR, tagOptionRow);
	watchElement(OPTION_ICON_SELECTOR, tagOptionFromIcon);
})();
