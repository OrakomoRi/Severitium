import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';
import { continuousClearAllInlineStyle } from '../../../libs/modules/InlineStyleRemover/InlineStyleRemover.js';
import { RARITY_COLORS } from '../../../libs/modules/constants/RarityColors.js';

(function () {
	const RECEIVED_CARD_SELECTOR = '.ReceivedRewardsComponentStyle-rewards .ReceivedRewardsComponentStyle-stringRewards > div';
	const OPENING_CARD_SELECTOR = '.AnimationOpenContainerComponentStyle-rewardContainer > div';
	const CARD_SELECTOR = `${RECEIVED_CARD_SELECTOR}, ${OPENING_CARD_SELECTOR}`;

	const RECEIVED_CORNER_SELECTOR = `${RECEIVED_CARD_SELECTOR} .RewardCardComponentStyle-cornerBlock > div`;
	const CORNER_SELECTOR = `${RECEIVED_CORNER_SELECTOR}, ${OPENING_CARD_SELECTOR} > div:first-child`;

	const COUNT_WRAP_SELECTOR = `${RECEIVED_CARD_SELECTOR} .RewardCardComponentStyle-rewardCount > div, ${OPENING_CARD_SELECTOR} .RewardCardComponentStyle-rewardCount > div`;
	const COUNT_SPAN_SELECTOR = `${RECEIVED_CARD_SELECTOR} .RewardCardComponentStyle-rewardCount > div > span, ${OPENING_CARD_SELECTOR} .RewardCardComponentStyle-rewardCount > div > span`;

	const CURRENCY_COLORS = {
		crystal: '0, 212, 255',
		tancoin: '255, 204, 0',
		ruby: '255, 102, 102',
	};

	const colorToRarity = new Map(
		Object.entries(RARITY_COLORS).flatMap(([rarity, colors]) =>
			colors.map(color => [color, rarity])
		)
	);

	const colorToCurrency = new Map(
		Object.entries(CURRENCY_COLORS).map(([currency, color]) => [color, currency])
	);

	const rarityWatcher = createRuleWatcher({ values: [...colorToRarity.keys()] });
	const currencyWatcher = createRuleWatcher({
		values: [...colorToCurrency.keys()],
		properties: ['color'],
	});

	/** Tag a reward card with the rarity its corner block's background color stands for. */
	function tagRarity(corner) {
		const card = corner.closest(CARD_SELECTOR);
		if (!card) return;
		const rarity = colorToRarity.get(rarityWatcher.resolveElement(corner));
		if (rarity && card.getAttribute('data-rarity') !== rarity) {
			card.setAttribute('data-rarity', rarity);
		}
	}

	/** Tag a reward count span with its currency when the game colors it as crystals, tankoins, or rubies. */
	function tagCurrency(span) {
		const currency = colorToCurrency.get(currencyWatcher.resolveElement(span));
		if (currency) {
			if (span.getAttribute('data-currency') !== currency) {
				span.setAttribute('data-currency', currency);
			}
		} else if (span.hasAttribute('data-currency')) {
			span.removeAttribute('data-currency');
		}
	}

	continuousClearAllInlineStyle(RECEIVED_CORNER_SELECTOR, ['width', 'height']);

	bindInsert(rarityWatcher, CORNER_SELECTOR, tagRarity);
	watchElement(CORNER_SELECTOR, tagRarity);

	bindInsert(currencyWatcher, COUNT_SPAN_SELECTOR, tagCurrency);
	watchElement(COUNT_SPAN_SELECTOR, tagCurrency);
	watchElement(COUNT_WRAP_SELECTOR, wrap => {
		const span = wrap.querySelector(':scope > span');
		if (span) tagCurrency(span);
	});
})();
