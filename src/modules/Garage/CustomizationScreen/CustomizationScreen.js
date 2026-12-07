import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const SCREEN_SELECTOR = '.GarageCommonStyle-positionContentAlteration';
	const CARD_SELECTOR = '.SkinsAndAlterationsStyle-SkinsVerticalComponent > div';
	const CARD_COIN_SELECTOR = '.SkinsAndAlterationsStyle-SkinsVerticalComponent .SkinCellStyle-discountCell .GarageCommonStyle-iconCoinSmall';
	const PREVIEW_SELECTOR = `${SCREEN_SELECTOR} > div:first-child > div:first-child > div.-backgroundImageContain`;
	const BUTTON_SELECTOR = `${SCREEN_SELECTOR} .SquarePriceButtonComponentStyle-commonBlockButton`;

	const CURRENCY_MAP = new Map([
		['crystalSmall', 'crystal'],
		['ruby', 'ruby'],
		['tancoin', 'tancoin'],
	]);

	// Order matters: border/locked states must be matched before active currency/action fills
	const BUTTON_STATE_MAP = new Map([
		['rgba(0, 212, 255, 0.25)', 'rank'],
		['rgba(255, 255, 255, 0.25)', 'locked'],
		['rgba(255, 255, 255, 0.1)', 'disabled'],
		['rgb(255, 102, 102)', 'ruby'],
		['rgb(0, 212, 255)', 'crystal'],
		['rgb(255, 204, 0)', 'tancoin'],
		['rgb(118, 255, 51)', 'equip'],
		['rgba(191, 213, 255, 0.25)', 'unequip'],
	]);

	const selectedWatcher = createRuleWatcher({
		values: ['rgb(255, 255, 255)'],
		properties: ['box-shadow'],
	});

	const currencyWatcher = createRuleWatcher({
		values: [...CURRENCY_MAP.keys()],
		properties: ['background-image'],
	});

	const unavailablePreviewWatcher = createRuleWatcher({
		values: ['unavailable'],
		properties: ['background-image'],
	});

	const buttonWatcher = createRuleWatcher({
		values: [...BUTTON_STATE_MAP.keys()],
		properties: ['background-image', 'background-color', 'box-shadow'],
	});

	const lockIconWatcher = createRuleWatcher({
		values: ['smallLockIcon'],
		properties: ['background-image'],
	});

	function setAttrIfChanged(el, name, value) {
		if (el.getAttribute(name) !== value) {
			el.setAttribute(name, value);
		}
	}

	function tagCardSelection(card) {
		setAttrIfChanged(card, 'data-state', selectedWatcher.resolveElement(card) ? 'selected' : '');
	}

	function tagCardCurrency(coin) {
		const container = coin.closest('.SquarePriceButtonComponentStyle-priceStyle') || coin.parentElement;
		if (!container) return;
		const key = currencyWatcher.resolveElement(coin);
		const currency = key ? CURRENCY_MAP.get(key) : '';
		setAttrIfChanged(container, 'data-currency', currency);
	}

	function tagPreviewState(preview) {
		setAttrIfChanged(preview, 'data-unavailable', unavailablePreviewWatcher.resolveElement(preview) ? 'true' : '');
	}

	function tagActionButton(button) {
		const raw = buttonWatcher.resolveElement(button);
		let state = raw ? BUTTON_STATE_MAP.get(raw) : '';
		if (state === 'rank') {
			const icon = button.querySelector('[class*="backgroundimage"i]');
			if (icon && lockIconWatcher.resolveElement(icon)) state = 'rank-lock';
		}
		setAttrIfChanged(button, 'data-state', state);
	}

	function bindInsert(watcher, targetSelector, handler) {
		watcher.onInsert(({ selector }) => {
			if (selector.includes(':')) return;
			try {
				for (const el of document.querySelectorAll(targetSelector)) {
					if (el.matches(selector)) handler(el);
				}
			} catch (e) {
				// invalid selector — skip
			}
		});
	}

	bindInsert(selectedWatcher, CARD_SELECTOR, tagCardSelection);
	bindInsert(currencyWatcher, CARD_COIN_SELECTOR, tagCardCurrency);
	bindInsert(unavailablePreviewWatcher, PREVIEW_SELECTOR, tagPreviewState);
	bindInsert(buttonWatcher, BUTTON_SELECTOR, tagActionButton);

	lockIconWatcher.onInsert(({ selector }) => {
		if (selector.includes(':')) return;
		try {
			for (const button of document.querySelectorAll(`${BUTTON_SELECTOR}[data-state='rank']`)) {
				const icon = button.querySelector('[class*="backgroundimage"i]');
				if (icon && icon.matches(selector)) {
					setAttrIfChanged(button, 'data-state', 'rank-lock');
				}
			}
		} catch (e) {
			// invalid selector — skip
		}
	});

	watchElement(CARD_SELECTOR, tagCardSelection);
	watchElement(CARD_COIN_SELECTOR, tagCardCurrency);
	watchElement(PREVIEW_SELECTOR, tagPreviewState);
	watchElement(BUTTON_SELECTOR, tagActionButton);
})();
