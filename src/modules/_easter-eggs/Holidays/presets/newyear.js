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
			key: 'garage-description',
			kind: 'corner',
			selector: '.TanksPartComponentStyle-descriptionContainer .ItemDescriptionComponentStyle-captionDevice',
			pos: 'top-right',
			outset: true,
			assets: ORNAMENT_POOL,
			interactive: true,
		},
		{
			key: 'probattles-empty',
			kind: 'corner',
			selector: '.BattleInfoComponentStyle-commonBlockSelectBattle',
			pos: 'top-right',
			inset: true,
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
			key: 'dialog-modal',
			kind: 'corner',
			selector: '.DialogContainerComponentStyle-container',
			pos: 'top-left',
			assets: ['gold-pine', 'ruby-bauble', 'crystal-star'],
		},
	],
};
