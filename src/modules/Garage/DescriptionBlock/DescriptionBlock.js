import { onMutation, watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';
import { RARITY_COLORS } from '../../../libs/modules/constants/RarityColors.js';

(function () {
	const BUTTON_SELECTOR = '.GarageSuppliesComponentStyle-containerButtons .GarageCommonStyle-bigActionButton';

	// Currency of a price icon, by a fragment of its background image URL (`crystalSmall.<hash>.svg`)
	const CURRENCY_BY_ICON = new Map([
		['crystalSmall', 'crystal'],
		['ruby', 'ruby'],
	]);

	const iconWatcher = createRuleWatcher({
		values: [...CURRENCY_BY_ICON.keys()],
		properties: ['background-image', 'background'],
	});

	/** Tag a supply purchase button with the currency of its price icon, or `disabled` without one. */
	function tagButton(el) {
		const icon = el.querySelector('.GarageCommonStyle-iconCoinSmall');
		const currency = icon && CURRENCY_BY_ICON.get(iconWatcher.resolveElement(icon));
		el.setAttribute('data-price', currency || 'disabled');
	}

	onMutation(mutations => {
		for (const { addedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;

				const buttons = node.matches(BUTTON_SELECTOR)
					? [node]
					: [...node.querySelectorAll(BUTTON_SELECTOR)];

				for (const button of buttons) tagButton(button);
			}
		}
	});

	const rarityByColor = new Map(
		Object.entries(RARITY_COLORS).flatMap(([rarity, colors]) =>
			colors.map(color => [`rgb(${color})`, rarity])
		)
	);

	const colorWatcher = createRuleWatcher({ values: [...rarityByColor.keys()], properties: ['color'] });

	/** Tag a paint title with the rarity its text color stands for. */
	function tagRarity(el) {
		el.setAttribute('data-rarity', rarityByColor.get(colorWatcher.resolveElement(el)) ?? '');
	}

	watchElement('.PaintsCollectionComponentStyle-headlinePaint > h3', tagRarity);
})();
