import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { singleClearAllInlineStyle } from '../../../libs/modules/InlineStyleRemover/InlineStyleRemover.js';

(function () {
	const ITEM_CONTAINER_SELECTOR = '.UserProgressComponentStyle-modalWrapper .UserProgressComponentStyle-itemContainer';

	function processItemContainer(container) {
		singleClearAllInlineStyle(container);
		for (const child of container.querySelectorAll('*')) {
			singleClearAllInlineStyle(child);
		}

		for (const div of container.querySelectorAll('div')) {
			const isNameOnlyChild = div.children.length === 1 && div.firstElementChild.classList.contains('UserProgressComponentStyle-itemName');
			if (isNameOnlyChild) {
				div.classList.add('UserProgressComponentStyle-itemNameBlock');
				continue;
			}

			if (div.classList.length === 0 && div.children.length === 0 && div.textContent.trim().length > 0) {
				div.classList.add('UserProgressComponentStyle-itemText');
			}
		}
	}

	watchElement(ITEM_CONTAINER_SELECTOR, processItemContainer, { attributeFilter: [] });
})();
