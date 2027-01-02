import { signal } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const SORT_SELECTOR = '.TableComponentStyle-commonSort';
	const ACTIVE_ARROW_COLOR = 'rgb(118, 255, 51)';
	const STATE_ATTRIBUTE = 'data-sort-state';

	/** @enum {string} */
	const SortState = {
		neutral: 'neutral',
		up: 'up',
		down: 'down',
	};

	// The sorted column, kept so a click resets it without querying every header
	let activeSortElement = document.querySelector(`${SORT_SELECTOR}[${STATE_ATTRIBUTE}="${SortState.up}"], ${SORT_SELECTOR}[${STATE_ATTRIBUTE}="${SortState.down}"]`);

	/** Read the initial sort state of a column from the color the game gives its arrows. */
	function initializeSortState(sortElement) {
		if (sortElement.hasAttribute(STATE_ATTRIBUTE)) {
			const existing = sortElement.getAttribute(STATE_ATTRIBUTE);
			if (existing === SortState.up || existing === SortState.down) activeSortElement = sortElement;
			return;
		}
		const arrows = sortElement.querySelectorAll('.TableComponentStyle-sortIndicatorUpDown');
		if (arrows.length !== 2) return;

		const [upArrow, downArrow] = arrows;
		const state =
			getComputedStyle(upArrow).backgroundColor === ACTIVE_ARROW_COLOR ? SortState.up :
			getComputedStyle(downArrow).backgroundColor === ACTIVE_ARROW_COLOR ? SortState.down :
			SortState.neutral;

		sortElement.setAttribute(STATE_ATTRIBUTE, state);
		if (state !== SortState.neutral) activeSortElement = sortElement;
	}

	/** A click sorts by the clicked column: reset the previous one and flip this one's direction. */
	function handleSortClick(sortElement) {
		if (activeSortElement && !activeSortElement.isConnected) {
			activeSortElement = null;
		}
		if (activeSortElement && activeSortElement !== sortElement) {
			activeSortElement.setAttribute(STATE_ATTRIBUTE, SortState.neutral);
		}
		activeSortElement = sortElement;

		const currentState = sortElement.getAttribute(STATE_ATTRIBUTE);
		sortElement.setAttribute(STATE_ATTRIBUTE, currentState === SortState.down ? SortState.up : SortState.down);
	}

	onMutation(mutations => {
		if (activeSortElement && !activeSortElement.isConnected) {
			activeSortElement = null;
		}
		for (const { addedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.matches(SORT_SELECTOR)) initializeSortState(node);
				else node.querySelectorAll(SORT_SELECTOR).forEach(initializeSortState);
			}
		}
	});

	document.body.addEventListener('click', ({ target }) => {
		const sortElement = target.closest('th')?.querySelector(SORT_SELECTOR);
		if (sortElement) handleSortClick(sortElement);
	}, { signal });

	document.querySelectorAll(SORT_SELECTOR).forEach(initializeSortState);
})();
