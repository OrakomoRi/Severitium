import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const CHECKBOX_SELECTOR = '.CheckBoxStyle-checkbox input[type="checkbox"]';
	// The game draws an unchecked box with an `incorrect*.svg` icon
	const UNCHECKED_ICON_RE = /\/incorrect[^/]*\.svg["']?\)?$/;

	// Inputs already initialized; an input removed and inserted again is initialized again
	const processedCheckboxes = new WeakSet();
	let lastClickedInput = null;

	/**
	 * Read the state the game draws on a checkbox (the `::before` icon of its label's span) into
	 * `data-state` and `checked`, without a transition for this first paint.
	 */
	function initializeCheckbox(input) {
		if (processedCheckboxes.has(input)) return;

		const span = input.closest('label')?.querySelector('span');
		if (!span) return;

		const icon = getComputedStyle(span, '::before').backgroundImage || '';
		const state = UNCHECKED_ICON_RE.test(icon) ? 'off' : 'on';

		input.classList.add('no-transition');
		input.setAttribute('data-state', state);
		input.checked = state === 'on';
		processedCheckboxes.add(input);
	}

	/** Flip `data-state` of a clicked checkbox; a second event for the same click is ignored. */
	function handleClick(e) {
		const input = e.target.closest('[class*="checkbox" i]')?.querySelector('label > input[type="checkbox"]');
		if (!input) return;

		if (input.classList.contains('no-transition')) input.classList.remove('no-transition');

		// The label's click and the click it forwards to the input arrive within the same task
		if (input === lastClickedInput) return;
		lastClickedInput = input;
		setTimeout(() => {
			lastClickedInput = null;
		}, 50);

		input.setAttribute('data-state', input.getAttribute('data-state') === 'on' ? 'off' : 'on');
	}

	document.querySelectorAll('input[type="checkbox"]').forEach(initializeCheckbox);

	onMutation(mutations => {
		for (const { addedNodes, removedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.matches(CHECKBOX_SELECTOR)) initializeCheckbox(node);
				else node.querySelectorAll(CHECKBOX_SELECTOR).forEach(initializeCheckbox);
			}

			for (const node of removedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.matches(CHECKBOX_SELECTOR)) processedCheckboxes.delete(node);
				else node.querySelectorAll(CHECKBOX_SELECTOR).forEach(input => processedCheckboxes.delete(input));
			}
		}
	});

	document.body.addEventListener('click', handleClick, true);
})();
