import { onDispose } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { elementHasStyleRule } from '../../../libs/modules/StyleRuleInspector/StyleRuleInspector.js';

(function () {
	// Background the game gives the active category button
	const ACTIVE_COLOR = 'rgba(255, 255, 255, 0.15)';
	const BUTTON_SELECTOR = '.ContainerInfoComponentStyle-rewardsMenu > div:not([class*="hotkey"i])';
	const TEXT_SELECTOR = '.ContainersComponentStyle-navigationBlockForCategories .ContainerInfoComponentStyle-typeRewardsBlock .ContainerInfoComponentStyle-rewardText';
	const FIRST_HOTKEY_SELECTOR = '.ContainerInfoComponentStyle-rewardsMenu > div[class*="hotkey"i]:first-of-type';
	const LAST_HOTKEY_SELECTOR = '.ContainerInfoComponentStyle-rewardsMenu > div[class*="hotkey"i]:last-of-type';
	const REWARDS_MENU_SELECTOR = '.ContainerInfoComponentStyle-rewardsMenu';

	// Rarity of a category, by a fragment of its icon's URL; checked in this order
	const RARITY_BY_ICON = [
		['all', 'all'],
		['casual', 'common'],
		['uncommon', 'uncommon'],
		['rare', 'rare'],
		['epic', 'epic'],
		['legendary', 'legendary'],
		['red', 'mythical'],
	];

	let eventListenersActive = false;

	/** The rarity a category icon stands for; `all` when none matches. */
	function getRarityFromSrc(src) {
		const lowerSrc = src.toLowerCase();
		return RARITY_BY_ICON.find(([fragment]) => lowerSrc.includes(fragment))?.[1] ?? 'all';
	}

	/** Set the active state of a category button and, for the active one, the rarity of the category text. */
	function applyDataState(element, isActive) {
		if (!isActive) {
			element.removeAttribute('data-state');
			return;
		}

		element.setAttribute('data-state', 'active');
		const src = element.querySelector('img')?.getAttribute('src');
		if (src) document.querySelector(TEXT_SELECTOR)?.setAttribute('data-rarity', getRarityFromSrc(src));
	}

	/** Make the button at `index` the only active one. */
	function activate(elements, index) {
		elements.forEach((el, i) => applyDataState(el, i === index));
	}

	/** Move to the previous (`-1`) or next (`1`) category, wrapping around; the first one when none is active. */
	function navigate(direction) {
		const elements = [...document.querySelectorAll(BUTTON_SELECTOR)];
		const index = elements.indexOf(document.querySelector(`${BUTTON_SELECTOR}[data-state="active"]`));
		activate(elements, index === -1 ? 0 : (index + direction + elements.length) % elements.length);
	}

	function handleClick(event) {
		const clickedElement = event.target.closest(BUTTON_SELECTOR);
		if (clickedElement) {
			const elements = [...document.querySelectorAll(BUTTON_SELECTOR)];
			activate(elements, elements.indexOf(clickedElement));
		}

		if (event.target.closest(FIRST_HOTKEY_SELECTOR)) navigate(-1);
		if (event.target.closest(LAST_HOTKEY_SELECTOR)) navigate(1);
	}

	function isEditableTarget(target) {
		if (!target || target.nodeType !== Node.ELEMENT_NODE) return false;
		const tag = target.tagName;
		return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
	}

	function handleKeydown(event) {
		if (event.ctrlKey || event.altKey || event.metaKey || isEditableTarget(event.target)) return;
		if (event.code === 'KeyQ') navigate(-1);
		else if (event.code === 'KeyE') navigate(1);
	}

	function addEventListeners() {
		if (eventListenersActive) return;
		document.addEventListener('click', handleClick);
		document.addEventListener('keydown', handleKeydown);
		eventListenersActive = true;
	}

	function removeEventListeners() {
		if (!eventListenersActive) return;
		document.removeEventListener('click', handleClick);
		document.removeEventListener('keydown', handleKeydown);
		eventListenersActive = false;
	}

	/** Read whether the game shows a new category button as active, bypassing Severitium's overrides. */
	function processElement(element) {
		applyDataState(element, elementHasStyleRule(element, {
			properties: ['background', 'background-color'],
			value: ACTIVE_COLOR
		}));
	}

	/** Whether `node` is a category button or holds the rewards menu: it stays mounted even on empty categories. */
	function isRewardsMenu(node) {
		return node.matches(BUTTON_SELECTOR) ||
			node.matches(REWARDS_MENU_SELECTOR) ||
			node.querySelector(REWARDS_MENU_SELECTOR) !== null;
	}

	onMutation(mutations => {
		for (const { addedNodes, removedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (isRewardsMenu(node)) addEventListeners();
				if (node.matches(BUTTON_SELECTOR)) processElement(node);
				node.querySelectorAll(BUTTON_SELECTOR).forEach(processElement);
			}

			for (const node of removedNodes) {
				if (node.nodeType === Node.ELEMENT_NODE && isRewardsMenu(node) && !document.querySelector(REWARDS_MENU_SELECTOR)) {
					removeEventListeners();
				}
			}
		}
	});

	if (document.querySelector(REWARDS_MENU_SELECTOR)) {
		addEventListeners();
		document.querySelectorAll(BUTTON_SELECTOR).forEach(processElement);
	}

	onDispose(removeEventListeners);
})();
