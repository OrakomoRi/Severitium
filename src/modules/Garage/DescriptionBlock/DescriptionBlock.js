import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';
import { RARITY_COLORS } from '../../../libs/modules/constants/RarityColors.js';

(function () {
	const BUTTON_SELECTOR = '.GarageSuppliesComponentStyle-containerButtons .GarageCommonStyle-bigActionButton';
	const ICON_SELECTOR = `${BUTTON_SELECTOR} .GarageCommonStyle-iconCoinSmall`;
	const RARITY_SELECTOR = '.PaintsCollectionComponentStyle-headlinePaint > h3';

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

	function tagButtonFromIcon(icon) {
		const button = icon.closest(BUTTON_SELECTOR);
		if (button) tagButton(button);
	}

	bindInsert(iconWatcher, ICON_SELECTOR, tagButtonFromIcon);
	watchElement(BUTTON_SELECTOR, tagButton);
	watchElement(ICON_SELECTOR, tagButtonFromIcon);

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

	bindInsert(colorWatcher, RARITY_SELECTOR, tagRarity);
	watchElement(RARITY_SELECTOR, tagRarity);
})();
