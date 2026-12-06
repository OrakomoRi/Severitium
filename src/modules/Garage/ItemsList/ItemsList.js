import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';
import { continuousClearInlineStyle } from '../../../libs/modules/InlineStyleRemover/InlineStyleRemover.js';

(function () {
	const CARD_SELECTOR = '.ListItemsComponentStyle-itemsContainer .garage-item';
	const RARITY_ICON_SELECTOR = ".ListItemsComponentStyle-itemsContainer .garage-item img[src*='categoryrarities'i]";
	const TIER_SELECTOR = '.ListItemsComponentStyle-itemsContainer .garage-item .GarageItemComponentStyle-descriptionDevice > h2';
	const AMOUNT_SELECTOR = '.ListItemsComponentStyle-itemsContainer .garage-item .GarageItemComponentStyle-amountItemsScroll';
	const PAINT_FILTER_SELECTOR = '.PaintsCollectionComponentStyle-commonBlockPaint > div';
	const PAINT_LAYOUT_TOGGLE_SELECTOR = '.PaintsCollectionComponentStyle-captionPaint > div:last-child';

	const RARITY_FILTER_MAP = new Map([
		['hue-rotate(190deg)', 'common'],
		['hue-rotate(37deg)', 'uncommon'],
		['hue-rotate(149deg)', 'rare'],
		['hue-rotate(223deg)', 'epic'],
		['hue-rotate(359deg)', 'legendary'],
		['hue-rotate(337deg)', 'mythical'],
		['hue-rotate(352deg)', 'mythical'],
	]);

	const mountedWatcher = createRuleWatcher({
		values: ['rgba(118, 255, 51, 0.15)', 'rgb(118, 255, 51, 0.15)'],
		properties: ['background-color'],
	});

	const selectedWatcher = createRuleWatcher({
		values: ['rgb(255, 255, 255)'],
		properties: ['box-shadow'],
	});

	const rarityWatcher = createRuleWatcher({
		values: [...RARITY_FILTER_MAP.keys()],
		properties: ['filter'],
	});

	const maxTierWatcher = createRuleWatcher({
		values: ['rgb(118, 255, 51)'],
		properties: ['color'],
	});

	const paintFilterWatcher = createRuleWatcher({
		values: ['rgba(255, 255, 255, 0.15)'],
		properties: ['background-color'],
	});

	const paintLayoutWatcher = createRuleWatcher({
		values: ['menuCarouselOneRow', 'menuCarouselTwoRows'],
		properties: ['background-image'],
	});

	function setAttrIfChanged(el, name, value) {
		if (el.getAttribute(name) !== value) {
			el.setAttribute(name, value);
		}
	}

	function tagCardState(el) {
		const isMounted = Boolean(mountedWatcher.resolveElement(el));
		const isSelected = Boolean(selectedWatcher.resolveElement(el));
		const state = isMounted && isSelected ? 'mounted-selected' : isMounted ? 'mounted' : isSelected ? 'selected' : '';
		setAttrIfChanged(el, 'data-state', state);
	}

	function tagCardRarity(card) {
		const icon = card.querySelector("img[src*='categoryrarities'i]");
		if (!icon) {
			if (card.hasAttribute('data-rarity')) card.removeAttribute('data-rarity');
			return;
		}
		const raw = rarityWatcher.resolveElement(icon);
		const rarity = raw ? RARITY_FILTER_MAP.get(raw) : '';
		setAttrIfChanged(card, 'data-rarity', rarity);
	}

	function tagTier(el) {
		setAttrIfChanged(el, 'data-max', maxTierWatcher.resolveElement(el) ? 'true' : '');
	}

	function tagPaintFilter(el) {
		setAttrIfChanged(el, 'data-active', paintFilterWatcher.resolveElement(el) ? 'true' : '');
	}

	function tagPaintLayout(el) {
		const raw = paintLayoutWatcher.resolveElement(el);
		const layout = raw === 'menuCarouselOneRow' ? 'one-row' : raw === 'menuCarouselTwoRows' ? 'two-rows' : '';
		setAttrIfChanged(el, 'data-layout', layout);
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

	bindInsert(mountedWatcher, CARD_SELECTOR, tagCardState);
	bindInsert(selectedWatcher, CARD_SELECTOR, tagCardState);
	bindInsert(rarityWatcher, RARITY_ICON_SELECTOR, icon => {
		const card = icon.closest('.garage-item');
		if (card) tagCardRarity(card);
	});
	bindInsert(maxTierWatcher, TIER_SELECTOR, tagTier);
	bindInsert(paintFilterWatcher, PAINT_FILTER_SELECTOR, tagPaintFilter);
	bindInsert(paintLayoutWatcher, PAINT_LAYOUT_TOGGLE_SELECTOR, tagPaintLayout);

	watchElement(CARD_SELECTOR, el => {
		tagCardState(el);
		tagCardRarity(el);
	});

	watchElement(RARITY_ICON_SELECTOR, icon => {
		const card = icon.closest('.garage-item');
		if (card) tagCardRarity(card);
	});

	watchElement(TIER_SELECTOR, tagTier);
	watchElement(PAINT_FILTER_SELECTOR, tagPaintFilter);
	watchElement(PAINT_LAYOUT_TOGGLE_SELECTOR, tagPaintLayout);

	continuousClearInlineStyle(AMOUNT_SELECTOR, ['color', 'margin-top']);
})();