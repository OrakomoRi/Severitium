/**
 * Declarative New Year holiday preset (23 Dec – 7 Jan).
 * Artwork lives in `src/assets/images/svg/holidays/newyear/*.svg` and is compiled
 * by `scripts/build-icons/build-icons.cjs` into `--severitium-holidays-newyear-*-icon`.
 */

const ORNAMENT_POOL = [
	'ruby-bauble',
	'candy-cane',
	'gold-pine',
	'crystal-star',
];

export const NEW_YEAR_PRESET = {
	id: 'NewYear',
	attr: 'newyear',
	slots: [
		// Full-width twinkling multicolor garland along bordered top panels
		{
			key: 'header-lobby',
			kind: 'garland',
			selector: '.MainScreenComponentStyle-containerPanel',
			channels: 3,
		},
		{
			key: 'header-inner',
			kind: 'garland',
			selector: '.BreadcrumbsComponentStyle-headerContainer',
			channels: 3,
		},

		// Lobby hero cards
		{
			key: 'lobby-play',
			kind: 'corner',
			selector: '.MainScreenComponentStyle-playButtonContainer',
			pos: 'top-left',
			assets: ['ruby-bauble', 'candy-cane', 'gold-pine'],
			interactive: true,
		},
		{
			key: 'lobby-elite-pass',
			kind: 'corner',
			selector: '.EventBattlePassLobbyComponentStyle-buttonEventBattlePass',
			pos: 'top-right',
			assets: ORNAMENT_POOL,
			interactive: true,
		},
		{
			key: 'lobby-common-pass',
			kind: 'pendant',
			selector: '.BattlePassLobbyComponentStyle-menuBattlePass',
			pos: 'bottom-right',
			assets: ORNAMENT_POOL,
			interactive: true,
		},
		{
			key: 'lobby-announcements',
			kind: 'corner',
			selector: '.AnnouncementHomeScreenComponentStyle-mainContainer',
			pos: 'top-right',
			assets: ORNAMENT_POOL,
			interactive: true,
		},

		// Cross-screen accents
		{
			key: 'containers-rewards',
			kind: 'pendant',
			selector: '.ContainersComponentStyle-infoPanel .ContainersComponentStyle-possibleRewardsBlock',
			pos: 'bottom-right',
			assets: ORNAMENT_POOL,
			interactive: true,
		},
		{
			key: 'garage-preview',
			kind: 'pendant',
			selector: '.TankParametersStyle-leftParamsContainer',
			pos: 'bottom-right',
			assets: ORNAMENT_POOL,
		},
		{
			key: 'garage-description',
			kind: 'corner',
			selector: '.TanksPartComponentStyle-descriptionContainer .ItemDescriptionComponentStyle-captionDevice',
			pos: 'top-right',
			assets: ORNAMENT_POOL,
			interactive: true,
		},
		{
			key: 'garage-paints-description',
			kind: 'corner',
			selector: '.PaintsCollectionComponentStyle-fullDescriptionPaint',
			pos: 'top-right',
			inset: true,
			assets: ORNAMENT_POOL,
			interactive: true,
		},
		{
			key: 'garage-upgrades',
			kind: 'corner',
			selector: '.TanksPartComponentStyle-tankPartUpgrades > .GarageCommonStyle-animatedBlurredRightBlock:has(.TanksPartComponentStyle-nameUpgradeable), .TanksPartComponentStyle-tankPartUpgrades > .GarageSuppliesComponentStyle-blockStats',
			pos: 'top-right',
			assets: ORNAMENT_POOL,
		},
		{
			key: 'garage-paints-action',
			kind: 'pendant',
			selector: '.PaintsCollectionComponentStyle-descriptionBlockCollection + .TanksPartComponentStyle-tankPartUpgrades',
			pos: 'bottom-right',
			assets: ORNAMENT_POOL,
			interactive: true,
		},
		{
			key: 'shop-menu',
			kind: 'corner',
			selector: '.NewShopCommonComponentStyle-commonContainer:has(> .NewShopCommonComponentStyle-commonBlockMenuShop)',
			pos: 'top-left',
			assets: ORNAMENT_POOL,
		},
		{
			key: 'challenges-info',
			kind: 'corner',
			selector: '.ChallengePurchaseComponentStyle-blockPurchase .ChallengePurchaseComponentStyle-infoPurchase, .ChallengePurchaseComponentStyle-blockPurchase .ChallengePurchaseComponentStyle-allLevel',
			pos: 'top-right',
			assets: ORNAMENT_POOL,
		},
		{
			key: 'clan-description',
			kind: 'corner',
			selector: '.ClanInfoComponentStyle-messageClan',
			pos: 'top-right',
			assets: ORNAMENT_POOL,
		},
		{
			key: 'settings-panel',
			kind: 'corner',
			selector: '.SettingsComponentStyle-containerBlock',
			pos: 'top-right',
			assets: ORNAMENT_POOL,
		},
		{
			key: 'battle-pause',
			kind: 'corner',
			selector: '.BattlePauseMenuDialogComponentStyle-content',
			pos: 'top-left',
			assets: ['gold-pine', 'ruby-bauble', 'crystal-star'],
		},
		{
			key: 'dialog-modal',
			kind: 'pendant',
			selector: '.DialogContainerComponentStyle-container, .ModalStyle-shaded > div:has(.HeadlineComponentStyle-popupHeadlineContent):not(:has(.UserInfoContainerStyle-tooltipContainer))',
			pos: 'bottom-right',
			assets: ['gold-pine', 'ruby-bauble', 'crystal-star'],
		},
	],
};
