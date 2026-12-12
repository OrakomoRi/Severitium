import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';
import { RARITY_COLORS } from '../../../libs/modules/constants/RarityColors.js';

(function () {
	const REWARD_SELECTOR = '.ContainersComponentStyle-infoPanel .ContainersComponentStyle-possibleRewardsBlock .ContainersComponentStyle-rewards > div';
	const ICON_SELECTOR = `${REWARD_SELECTOR} > div:first-child`;

	const colorToRarity = new Map(
		Object.entries(RARITY_COLORS).flatMap(([rarity, colors]) =>
			colors.map(color => [color, rarity])
		)
	);

	const ruleWatcher = createRuleWatcher({ values: [...colorToRarity.keys()] });

	/** Tag a reward card with the rarity its icon's background color stands for. */
	function tagRewardCard(icon) {
		const card = icon.parentElement;
		const rarity = colorToRarity.get(ruleWatcher.resolveElement(icon));
		if (card && rarity && card.getAttribute('data-rarity') !== rarity) {
			card.setAttribute('data-rarity', rarity);
		}
	}

	bindInsert(ruleWatcher, ICON_SELECTOR, tagRewardCard);

	watchElement(ICON_SELECTOR, icon => {
		// `add()` rewrites the attribute even when the class is there, which would wake this watcher again
		if (!icon.classList.contains('RewardCardComponentStyle-rarityBlock')) {
			icon.classList.add('RewardCardComponentStyle-rarityBlock');
		}
		tagRewardCard(icon);
	});
})();
