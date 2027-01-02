import { onDispose } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { onMutation, watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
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
	const activeWatcher = createRuleWatcher({
		values: [activeColor],
		properties: ['background', 'background-color'],
	});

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

	/** Mark `card` as active (or clear its active flag) based on the game's stylesheet rules. */
	function syncCardActive(card) {
		if (activeWatcher.resolveElement(card)) {
			if (currentActive && currentActive !== card) {
				currentActive.removeAttribute('data-state');
			}
			card.setAttribute('data-state', 'active');
			currentActive = card;
			syncRarityLabel(card);
		} else if (card === currentActive) {
			card.removeAttribute('data-state');
			currentActive = null;
		}
	}

	/** Re-tag the card of a color block, and the label when that card is the active one. */
	function tagRarityBlock(rarityBlock) {
		const card = rarityBlock.parentElement;
		if (!card) return;
		const rarity = resolveRarity(card);
		if (rarity && card === currentActive) document.querySelector(labelSelector)?.setAttribute('data-rarity', rarity);
	}

	bindInsert(ruleWatcher, rarityBlockScope, tagRarityBlock);
	bindInsert(activeWatcher, cardSelector, syncCardActive);

	/** Menu buttons and hotkeys switch the category; a click on a card makes it the active one. */
	function handleClick(event) {
		if (event.target.closest(menuButtonSelector) ||
			event.target.closest(menuFirstHotkeySelector) ||
			event.target.closest(menuLastHotkeySelector)) {
			queueMicrotask(updateToZeroState);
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
			queueMicrotask(updateToZeroState);
		}
	}

	/**
	 * Move `data-state` to the card the game marks as active, and re-tag every card's rarity: a category
	 * switch can reuse card elements for other rewards.
	 */
	function updateToZeroState() {
		let activeCard = null;
		for (const card of document.querySelectorAll(cardSelector)) {
			resolveRarity(card);
			if (!activeCard && activeWatcher.resolveElement(card)) activeCard = card;
		}

		if (!activeCard) return;
		if (currentActive && currentActive !== activeCard) {
			currentActive.removeAttribute('data-state');
		}
		activeCard.setAttribute('data-state', 'active');
		currentActive = activeCard;
		syncRarityLabel(activeCard);
	}

	/** Listen to clicks and keys while the rewards screen is open. */
	function addEventListeners() {
		if (eventListenersActive) return;
		document.body.addEventListener('click', handleClick);
		document.body.addEventListener('keydown', handleKeydown);
		eventListenersActive = true;
	}

	/** Stop listening and forget the active card once the screen closes. */
	function removeEventListeners() {
		if (!eventListenersActive) return;
		document.body.removeEventListener('click', handleClick);
		document.body.removeEventListener('keydown', handleKeydown);
		eventListenersActive = false;
		currentActive = null;
		syncRarityLabel(null);
	}

	watchElement(cardSelector, card => {
		resolveRarity(card);
		syncCardActive(card);
	});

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
					updateToZeroState();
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

	if (document.querySelector(containerSelector)) {
		addEventListeners();
		updateToZeroState();
	}

	onDispose(removeEventListeners);
})();
