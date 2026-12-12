import { watchElement } from '../MutationHandler/MutationHandler.js';

/**
 * Keep the given inline style properties off every element matching `selector`: they are removed when
 * the element appears and each time the game writes its `style` attribute again.
 *
 * @param {string} selector
 * @param {string[]} properties - Inline properties to remove, e.g. `['background', 'color']`
 */
export function continuousClearInlineStyle(selector, properties) {
	function clear(el) {
		if (!el.hasAttribute('style')) return;
		for (const prop of properties) {
			if (el.style.getPropertyValue(prop)) el.style.removeProperty(prop);
		}
		if (el.style.length === 0) el.removeAttribute('style');
	}
	watchElement(selector, clear, { attributeFilter: ['style'] });
}

/**
 * Keep the `style` attribute off every element matching `selector`: it is removed when the element
 * appears and each time the game writes it again.
 *
 * @param {string} selector
 */
export function continuousClearAllInlineStyle(selector) {
	watchElement(selector, el => {
		if (el.hasAttribute('style')) el.removeAttribute('style');
	}, { attributeFilter: ['style'] });
}

/**
 * Remove the `style` attribute of one element, once; its descendants are left as they are.
 *
 * @param {HTMLElement} el
 */
export function singleClearAllInlineStyle(el) {
	if (el.hasAttribute('style')) el.removeAttribute('style');
}
