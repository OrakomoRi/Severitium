import { onMutation, watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { findElementsByStyleRule } from '../../../libs/modules/StyleRuleInspector/StyleRuleInspector.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';
import { RARITY_COLORS } from '../../../libs/modules/constants/RarityColors.js';

(function () {
	const activeColor = 'rgba(255, 255, 255, 0.3)';

	const containerSelector = '.ContainerInfoComponentStyle-possibleRewardsContainer .ScrollBarStyle-itemsWrapper .ContainerInfoComponentStyle-itemsContainer';
	const cardSelector = '.ContainerInfoComponentStyle-possibleRewardsContainer .ScrollBarStyle-itemsWrapper .ContainerInfoComponentStyle-itemsContainer > div > div';
	const rarityBlockScope = `${cardSelector} > div:not(:has(*))`;

	const labelSelector = '.ContainerInfoComponentStyle-lootBoxDescriptionContainer .ContainerInfoComponentStyle-rewardCategoryName > span';

	const menuButtonSelector = '.ContainerInfoComponentStyle-rewardsMenu > div:not([class*="hotkey"i])';
	const menuFirstHotkeySelector = '.ContainerInfoComponentStyle-rewardsMenu > div[class*="hotkey"i]:first-of-type';
	const menuLastHotkeySelector = '.ContainerInfoComponentStyle-rewardsMenu > div[class*="hotkey"i]:last-of-type';

	let currentActive = null;
	let eventListenersActive = false;

	const colorToRarity = new Map(
		Object.entries(RARITY_COLORS).flatMap(([rarity, colors]) =>
			colors.map(color => [color, rarity])
		)
	);

	const ruleWatcher = createRuleWatcher({ values: [...colorToRarity.keys()] });

	/** Tag `card` with the rarity of its color block and return it, or `''` while the color is unknown. */
	function resolveRarity(card) {
		const rarityBlock = card.querySelector(':scope > div:not(:has(*))');
		if (!rarityBlock) return '';
		const rarity = colorToRarity.get(ruleWatcher.resolveElement(rarityBlock)) ?? '';
		if (rarity) card.setAttribute('data-rarity', rarity);
		return rarity;
	}

	/** Show the rarity of `card` (none for `null`) on the category label. */
	function syncRarityLabel(card) {
		const label = document.querySelector(labelSelector);
		if (!label) return;
		label.setAttribute('data-rarity', card ? resolveRarity(card) : '');
	}

	/** Re-tag the card of a color block, and the label when that card is the active one. */
	function tagRarityBlock(rarityBlock) {
		const card = rarityBlock.parentElement;
		if (!card) return;
		const rarity = resolveRarity(card);
		if (rarity && card === currentActive) document.querySelector(labelSelector)?.setAttribute('data-rarity', rarity);
	}

	bindInsert(ruleWatcher, rarityBlockScope, tagRarityBlock);

	/** Menu buttons and hotkeys switch the category; a click on a card makes it the active one. */
	function handleClick(event) {
		if (event.target.closest(menuButtonSelector) ||
			event.target.closest(menuFirstHotkeySelector) ||
			event.target.closest(menuLastHotkeySelector)) {
			updateToZeroState();
			return;
		}

		const clickedElement = event.target.closest(cardSelector);
		if (!clickedElement || clickedElement === currentActive) return;

		currentActive?.removeAttribute('data-state');
		clickedElement.setAttribute('data-state', 'active');
		currentActive = clickedElement;
		syncRarityLabel(clickedElement);
	}

	function isEditableTarget(target) {
		if (!target || target.nodeType !== Node.ELEMENT_NODE) return false;
		const tag = target.tagName;
		return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
	}

	/** Q and E switch the category, like the menu hotkeys. */
	function handleKeydown(event) {
		if (event.ctrlKey || event.altKey || event.metaKey || isEditableTarget(event.target)) return;
		if (event.code === 'KeyE' || event.code === 'KeyQ') {
			updateToZeroState();
		}
	}

	/** The card the game highlights as active, found through its stylesheet rules. */
	function findActiveCard() {
		let result = null;
		findElementsByStyleRule({
			scope: cardSelector,
			properties: ['background', 'background-color'],
			value: activeColor,
			callback: el => { if (!result) result = el; }
		});
		return result;
	}

	/**
	 * Move `data-state` to the card the game marks as active, and re-tag every card's rarity: a category
	 * switch can reuse card elements for other rewards.
	 */
	function updateToZeroState() {
		for (const card of document.querySelectorAll(cardSelector)) resolveRarity(card);

		const activeCard = findActiveCard();
		if (!activeCard || activeCard === currentActive) return;

		currentActive?.removeAttribute('data-state');
		activeCard.setAttribute('data-state', 'active');
		currentActive = activeCard;
		syncRarityLabel(activeCard);
	}

	/** Listen to clicks and keys while the rewards screen is open. */
	function addEventListeners() {
		if (eventListenersActive) return;
		document.body.addEventListener('click', handleClick);
		document.body.addEventListener('keyup', handleKeydown);
		eventListenersActive = true;
	}

	/** Stop listening and forget the active card once the screen closes. */
	function removeEventListeners() {
		if (!eventListenersActive) return;
		document.body.removeEventListener('click', handleClick);
		document.body.removeEventListener('keyup', handleKeydown);
		eventListenersActive = false;
		currentActive = null;
		syncRarityLabel(null);
	}

	watchElement(rarityBlockScope, rarityBlock => {
		if (!rarityBlock.classList.contains('RewardCardComponentStyle-rarityBlock')) {
			rarityBlock.classList.add('RewardCardComponentStyle-rarityBlock');
		}

		// The color rule may still be on its way: bindInsert() re-tags the block when it arrives
		tagRarityBlock(rarityBlock);
	});

	onMutation(mutations => processMutations(mutations));

	/** Follow the rewards screen opening and closing. */
	function processMutations(mutations) {
		mutations.forEach(({ addedNodes, removedNodes }) => {
			addedNodes.forEach(node => {
				if (node.nodeType !== Node.ELEMENT_NODE) return;
				if (node.matches(containerSelector) || node.querySelector(containerSelector)) {
					addEventListeners();
					requestAnimationFrame(updateToZeroState);
				}
			});
			removedNodes.forEach(node => {
				if (node.nodeType !== Node.ELEMENT_NODE) return;
				if (node.matches(containerSelector) || node.querySelector(containerSelector)) {
					removeEventListeners();
				}
			});
		});
	}
})();
