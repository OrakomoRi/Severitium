import { onDispose } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const CHECKBOX_SELECTOR = '.EntranceComponentStyle-checkbox';

	/**
	 * Replaces the visual representation of a checkbox in the DOM with a custom SVG checkbox
	 * and preserves the checkbox's text content
	 * 
	 * @param {HTMLElement} checkboxContainer - The container element containing the checkbox
	 */
	function replaceEntranceCheckbox(checkboxContainer) {
		const checkboxVisuals = checkboxContainer.querySelector('.CheckBoxStyle-checkbox > label > span');
		const checkboxText = checkboxContainer.querySelector(':scope > span');

		if (!checkboxVisuals || !checkboxText) return; // Ensure the required elements exist

		const template = document.createElement('template');
		template.innerHTML = `
			<svg class="severitium-checkbox-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22">
				<rect width="21" height="21" x=".5" y=".5" rx="3" />
				<path class="tick" fill="none" stroke-linecap="round" stroke-width="4" d="M4 10l5 5 9-9" />
			</svg>
			<span class="severitium-checkbox-text"></span>
		`;
		const svg = template.content.querySelector('.severitium-checkbox-icon');
		const textSpan = template.content.querySelector('.severitium-checkbox-text');
		textSpan.textContent = checkboxText.textContent;

		const textParent = checkboxText.parentNode;
		const textNextSibling = checkboxText.nextSibling;

		// Replace old checkbox visuals with the new nodes
		checkboxVisuals.replaceWith(svg, textSpan);

		// Remove the old text element
		checkboxText.remove();

		onDispose(() => {
			if (!svg.isConnected) return;
			svg.replaceWith(checkboxVisuals);
			textSpan.remove();
			if (textParent && textParent.isConnected) {
				textParent.insertBefore(checkboxText, textNextSibling && textNextSibling.parentNode === textParent ? textNextSibling : null);
			}
		});
	}

	/**
	 * Replace the checkboxes of entrance forms as they appear.
	 *
	 * @param {MutationRecord[]} mutations
	 */
	function processMutations(mutations) {
		for (const { addedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.matches(CHECKBOX_SELECTOR)) replaceEntranceCheckbox(node);
				node.querySelectorAll(CHECKBOX_SELECTOR).forEach(replaceEntranceCheckbox);
			}
		}
	}

	onMutation(processMutations);

	document.querySelectorAll(CHECKBOX_SELECTOR).forEach(replaceEntranceCheckbox);
})();