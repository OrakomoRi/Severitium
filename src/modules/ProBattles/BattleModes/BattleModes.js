import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const MODE_ITEM_SELECTOR = '.BattleModesComponentStyle-blockModesFilter > div';
	const MODE_ICON_SELECTOR = `${MODE_ITEM_SELECTOR} > .-maskImageContain`;
	const SEARCH_BUTTON_SELECTOR = '.ProBattlesComponentStyle-mainContainer .BattleModesComponentStyle-button + div:not(:has(.BattleModesComponentStyle-search))';

	// Container backgrounds distinguish selected vs selected-inactive (empty) modes
	const ITEM_STATE_MAP = new Map([
		['rgba(118, 255, 51, 0.25)', 'selected'],
		['rgba(118, 255, 51, 0.1)', 'selected-inactive'],
	]);

	// Game icon colors distinguish selected, selected-inactive, available (has battles), and inactive (empty) modes
	const ICON_STATE_MAP = new Map([
		['rgb(118, 255, 51)', 'selected'],
		['rgba(118, 255, 51, 0.3)', 'selected-inactive'],
		['rgb(191, 213, 255)', 'available'],
		['rgba(191, 213, 255, 0.5)', 'inactive'],
	]);

	const itemStateWatcher = createRuleWatcher({
		values: [...ITEM_STATE_MAP.keys()],
		properties: ['background-color'],
	});

	const iconStateWatcher = createRuleWatcher({
		values: [...ICON_STATE_MAP.keys()],
		properties: ['background-color'],
	});

	function setAttrIfChanged(el, name, value) {
		if (el.getAttribute(name) !== value) {
			el.setAttribute(name, value);
		}
	}

	function tagModeItem(item) {
		const itemRaw = itemStateWatcher.resolveElement(item);
		if (itemRaw) {
			setAttrIfChanged(item, 'data-state', ITEM_STATE_MAP.get(itemRaw));
			return;
		}
		const icon = item.querySelector(':scope > .-maskImageContain');
		const iconRaw = icon ? iconStateWatcher.resolveElement(icon) : '';
		setAttrIfChanged(item, 'data-state', iconRaw ? ICON_STATE_MAP.get(iconRaw) : '');
	}

	function tagModeFromIcon(icon) {
		const item = icon.parentElement;
		if (item && item.matches(MODE_ITEM_SELECTOR)) {
			tagModeItem(item);
		}
	}

	function tagSearchButton(button) {
		const raw = itemStateWatcher.resolveElement(button);
		setAttrIfChanged(button, 'data-state', raw === 'rgba(118, 255, 51, 0.25)' ? 'active' : '');
	}

	bindInsert(itemStateWatcher, MODE_ITEM_SELECTOR, tagModeItem);
	bindInsert(itemStateWatcher, SEARCH_BUTTON_SELECTOR, tagSearchButton);
	bindInsert(iconStateWatcher, MODE_ICON_SELECTOR, tagModeFromIcon);

	watchElement(MODE_ITEM_SELECTOR, tagModeItem);
	watchElement(SEARCH_BUTTON_SELECTOR, tagSearchButton);
	watchElement(MODE_ICON_SELECTOR, tagModeFromIcon);
})();
