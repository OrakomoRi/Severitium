import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { elementHasStyleRule } from '../../../libs/modules/StyleRuleInspector/StyleRuleInspector.js';

(function () {
	// Background the game gives the active section
	const ACTIVE_COLOR = 'rgba(255, 204, 0, 0.25)';
	const MENU_SELECTOR = '.NewShopCommonComponentStyle-commonBlockMenuShop';
	const ITEM_SELECTOR = 'div > div';
	const MENU_ITEM_SELECTOR = `${MENU_SELECTOR} > ${ITEM_SELECTOR}`;

	// The active item, kept so a click does not have to query every item
	let currentActive = null;

	/** Mark an item active when the game's own stylesheet does, bypassing Severitium's overrides. */
	function applyDataState(element) {
		const isActive = elementHasStyleRule(element, {
			properties: ['background', 'background-color'],
			value: ACTIVE_COLOR
		});
		if (isActive) {
			element.setAttribute('data-state', 'active');
			currentActive = element;
		} else {
			element.removeAttribute('data-state');
		}
	}

	/** Move `data-state` to the clicked section. */
	function handleClick(event) {
		const clickedElement = event.target.closest(MENU_ITEM_SELECTOR);
		if (!clickedElement || clickedElement === currentActive) return;

		currentActive?.removeAttribute('data-state');
		clickedElement.setAttribute('data-state', 'active');
		currentActive = clickedElement;
	}

	/** The section menu inside `node`, or `node` itself when it is the menu. */
	function findMenu(node) {
		return node.matches(MENU_SELECTOR) ? node : node.querySelector(MENU_SELECTOR);
	}

	onMutation(mutations => {
		for (const { addedNodes, removedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				const menu = findMenu(node);
				if (!menu) continue;
				menu.querySelectorAll(ITEM_SELECTOR).forEach(applyDataState);
				menu.addEventListener('click', handleClick);
			}

			for (const node of removedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				const menu = findMenu(node);
				if (!menu) continue;
				menu.removeEventListener('click', handleClick);
				currentActive = null;
			}
		}
	});
})();
