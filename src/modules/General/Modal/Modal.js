import { continuousClearAllInlineStyle, continuousClearInlineStyle } from '../../../libs/modules/InlineStyleRemover/InlineStyleRemover.js';

(function () {
	const CURRENCY_ICON_SRC = [
		'img[src*="/ruby."i]',
		'img[src*="/rubyBlack."i]',
		'img[src*="/crystalSmall"i]',
		'img[src*="/coin."i]',
		'img[src*="/coinBlack."i]',
		'img[src*="/tancoin."i]',
	].join(', ');
	const MODAL_SCOPE = '.ModalStyle-shaded > div:not([class*="battlepick"i])';
	const CURRENCY_WRAPPER = `div:has(> :only-child):has(> :is(${CURRENCY_ICON_SRC})):has(+ span)`;
	const CURRENCY_INLINE_STYLE_SELECTOR = [
		`${MODAL_SCOPE} ${CURRENCY_WRAPPER}`,
		`${MODAL_SCOPE} ${CURRENCY_WRAPPER} > img`,
		`${MODAL_SCOPE} ${CURRENCY_WRAPPER} + span`,
	].join(', ');
	const CURRENCY_DIRECT_AMOUNT_SELECTOR = `${MODAL_SCOPE} :is(${CURRENCY_ICON_SRC}) + span[style*="color"i]`;

	continuousClearAllInlineStyle(CURRENCY_INLINE_STYLE_SELECTOR);
	continuousClearInlineStyle(CURRENCY_DIRECT_AMOUNT_SELECTOR, ['color']);
})();
