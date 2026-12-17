import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { continuousClearAllInlineStyle, continuousClearInlineStyle, singleClearAllInlineStyle } from '../../../libs/modules/InlineStyleRemover/InlineStyleRemover.js';

(function () {
	const ITEM_CONTAINER_SELECTOR = '.UserProgressComponentStyle-modalWrapper .UserProgressComponentStyle-itemContainer';
	const CURRENCY_ICON_SRC = [
		'img[src*="/ruby."i]',
		'img[src*="/rubyBlack."i]',
		'img[src*="/crystalSmall"i]',
		'img[src*="/coin."i]',
		'img[src*="/coinBlack."i]',
		'img[src*="/tancoin."i]',
	].join(', ');
	const MODAL_SCOPE = ':is(.ModalStyle-shaded, .ModalStyle-rootHover) > div:not([class*="battlepick"i])';
	const CURRENCY_WRAPPER = `div:has(> :only-child):has(> :is(${CURRENCY_ICON_SRC})):has(+ span)`;
	const CURRENCY_INLINE_STYLE_SELECTOR = [
		`${MODAL_SCOPE} ${CURRENCY_WRAPPER}`,
		`${MODAL_SCOPE} ${CURRENCY_WRAPPER} > img`,
		`${MODAL_SCOPE} ${CURRENCY_WRAPPER} + span`,
	].join(', ');
	const CURRENCY_DIRECT_AMOUNT_SELECTOR = `${MODAL_SCOPE} :is(${CURRENCY_ICON_SRC}) + span[style*="color"i]`;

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
	continuousClearAllInlineStyle(CURRENCY_INLINE_STYLE_SELECTOR);
	continuousClearInlineStyle(CURRENCY_DIRECT_AMOUNT_SELECTOR, ['color']);
})();