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

		// New custom checkbox visuals
		const newCheckboxVisuals = `
			<svg class="severitium-checkbox-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22">
				<rect width="21" height="21" x=".5" y=".5" rx="3" />
				<path class="tick" fill="none" stroke-linecap="round" stroke-width="4" d="M4 10l5 5 9-9" />
			</svg>
			<span class="severitium-checkbox-text">${checkboxText.textContent}</span>
		`;

		// Replace old checkbox visuals with the new one
		checkboxVisuals.outerHTML = newCheckboxVisuals;

		// Remove the old text element
		checkboxText.remove();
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
				const checkboxContainer = node.matches(CHECKBOX_SELECTOR) ? node : node.querySelector(CHECKBOX_SELECTOR);
				if (checkboxContainer) replaceEntranceCheckbox(checkboxContainer);
			}
		}
	}

	onMutation(processMutations);

	document.querySelectorAll(CHECKBOX_SELECTOR).forEach(replaceEntranceCheckbox);
})();