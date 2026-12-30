import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	// Background the game gives the active section
	const ACTIVE_COLOR = 'rgba(255, 204, 0, 0.25)';
	const MENU_ITEM_SELECTOR = '.NewShopCommonComponentStyle-commonBlockMenuShop > div > div';

	const ruleWatcher = createRuleWatcher({ values: [ACTIVE_COLOR] });

	/** Mark an item active when the game's own stylesheet does, bypassing Severitium's overrides. */
	function applyDataState(element) {
		if (ruleWatcher.resolveElement(element)) {
			element.setAttribute('data-state', 'active');
		} else {
			element.removeAttribute('data-state');
		}
	}

	bindInsert(ruleWatcher, MENU_ITEM_SELECTOR, applyDataState);
	watchElement(MENU_ITEM_SELECTOR, applyDataState);
})();
