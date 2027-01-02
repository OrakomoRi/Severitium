# CHANGELOG

## [1.12.0] - 2027-01-02

### Added

- Live JS hot-reload without reloading the page in local development (`DevRuntime`, `Lifecycle`, and automatic rollback on errors)
- TypeScript support (`tsconfig.json`, `npm run typecheck`, and `.ts` support in the test harness)
- Local WebP image serving in `npm run dev` (replaces remote image URLs in dev so updated assets apply immediately)
- Contract tests for built bundles (`bundle-smoke.test.js`) and Live JS hot-reload (`hot-reload.test.js`)

### Changed

- Migrated JavaScript bundling from Rollup to Vite (`scripts/build-js/build-js.mjs`) with deterministic module order and smaller production bundles
- Reworked `scripts/dev/dev-server.cjs` to rebuild JS bundles in memory and only rebuild the changed entry (`loader` or `modules`)
- Updated stateful modules to clean up listeners, timers, observers, and DOM nodes during dev hot-reload
- Updated `scripts/README.md` and `tests/README.md` for Vite and TypeScript

### Fixed

- Entrance
  - EntranceIcons (switched button labels from `innerHTML` to `textContent`)
- Guarded `CSSStyleSheet.prototype.deleteRule` hook callbacks against subscriber exceptions

### Removed

- Rollup bundler (`rollup.config.js`, `rollup`, `@rollup/plugin-terser`)

## [1.11.0] - 2026-12-30

### Added

- Battle
  - BattleControls
  - BattleEnd
  - BattleHud
- Garage
  - CustomizationScreen
  - ItemsList
  - SuppliesKitModal
- General
  - ItemDescriptionModal
  - PremiumModal
  - Tooltip
  - TutorialModal
- Lobby
  - LowGSModal
- ProBattles
  - BattleCreate
  - BattleInfo
  - BattleList
  - BattleModes
- Ranks
  - RankProgressModal
  - RankupModal
- Shop
  - ConverterModal
- Modular holiday decorations engine with a New Year preset (twinkling top-bar garland, corner ornaments, and hanging pendants with a toggle in Theme Settings) :tada:
- Local development server (`npm run dev`), dev userscript with hot-reload (`DevHotReload`), and branch preview channels (`channel-builds`) :tada:
- Automated headless Chromium contract test suite and performance benchmark harness (`tests/`)

### Changed

- Battle
  - BattleChat
  - BattlePause
  - BattleTab
    - ColorfulResists
    - TabContainer
- Challenges
  - ChallengesScreen
- Clan
  - ClanModal
  - ExistingClan
- Containers
  - ContainersOpening
  - ContainersScreen
  - PossibleRewardsMenu
  - PossibleRewardsScreen
- Entrance
  - EntranceForms
  - EntranceIcons
  - EntranceLinks
- Friends
  - FriendsScreen
- Garage
  - DescriptionBlock
  - PreviewScreen
  - UpgradesBlock
- General
  - CheckboxInput
  - ClientInfo
  - CommonSort
  - Dropdown
  - GameIcon
  - LoadingScreen
  - Modal
  - Notification
  - PlayerContextMenu
  - RangeInput
  - ScrollingCards
  - TopMenu
  - TopPanel
- Lobby
  - BattleSelect
    - BattleType
  - Challenges
    - CommonChallenges
  - ChatWindow
  - GroupBlock
  - MainMenu
  - PlayButton
- Quests
  - ContractsScreen
  - QuestsScreen
- Ranks
  - RanksScreen
- Settings
  - SettingsContent
  - ThemeSettings
- Shop
  - MainScreen
  - SectionMenu
  - ShopWindow
  - SuccessfulPurchase
- Variables
- Split monolithic `Modal` styles into a lean base layer and dedicated modal modules (`PremiumModal`, `TutorialModal`, `ItemDescriptionModal`, `SuppliesKitModal`, `LowGSModal`, `RankProgressModal`, `RankupModal`, `ConverterModal`, `Tooltip`)
- Upgraded `MutationHandler` (microtask flushing, failure isolation, pre-body support) and `StyleRuleInterceptor` (`bindInsert`, scoped descendants, `deleteRule` fallback) for lower latency and zero mount micro-flicker
- Reworked `CustomTips` to inject tips cleanly in DOM without patching `localStorage` or running a 60 fps loop
- Hardened host bridges (`severitium.user.js`, `severitium.client.js`, `severitium.dev.user.js`) with URL/storage allowlists, timeouts, acknowledgement responses, and CSS/HTML sanitization across injector, Theme Settings, and website
- Reworked release CI workflow (stable-only root loader updates, versioned prerelease loaders, deterministic builds with `package-lock.json`, automated contract test gate, old build & Vercel deployment cleanup)
- Consolidated build script docs into `scripts/README.md` and updated browser compatibility targets

### Fixed

- Battle
  - BattlePause (fixed hidden moderator/organizer buttons, disabled button contrast, and native hover tint bleed)
  - BattleTab (fixed pointer flicker on read-only header icons, own-row hover contrast, 4x50% resist fit, and narrow-screen layout)
- Challenges
  - ChallengesScreen (fixed bright seasonal backdrop contrast on Elite Challenges and aligned bottom action buttons)
- Entrance
  - EntranceForms (fixed browser autofill highlight bleed and checkbox styling)
- Friends
  - FriendsScreen (fixed Remove Friend confirmation modal text alignment)
- General
  - CheckboxInput (fixed broken `<label>` clicks by syncing `htmlFor` with input `id` and switched to native `:checked`/`:disabled` states)
  - LoadingScreen (eliminated original preloader flash with a `document-start` boot curtain, fixed starfield freeze before load completion, and prevented detaching React-owned progress nodes)
  - PlayerContextMenu (fixed hover highlight on cloned fade-out menus and added cleanup timeout fallback)
  - TopPanel (fixed 8-digit currency counter spacing and Tancoin container overflow)
- Lobby
  - ChatWindow (fixed duplicate select mounting, restored admin/clanmate/friend nickname colors, and fixed send button hover)
  - PlayButton (fixed disabled lock icon selector shifting when holiday ornaments are active and cancelled stale `rAF` timers)
- ProBattles
  - BattleInfo (fixed repeated invite copy state tagging)
  - BattleList (fixed stuck row hover icons on scroll and own-battle dot color)
- Settings
  - ThemeSettings (fixed null-storage recovery, Coloris/BreeziumSelect listener leaks on unmount, and heavy `backdrop-filter` blur)
- Fixed Electron client loader crash on failed fetches and renamed Cyrillic `Сoloris` folder to ASCII `Coloris`
- Removed all remaining unstable `ksc` CSS selectors across modules and restored optional icons compatibility for `1.9.x` hosts

### Removed

- `glitchium` library (`src/libs/modules/glitchium`, `site/libs/glitchium.min.js`, `HeroGlitchController`) and `RandomHoverGlitch` easter egg
- Unused `_extractFileName` utility, dead config/update branches, and redundant per-script README files

## [1.10.0] - 2026-08-21

### Added

- Garage
  - DescriptionBlock
  - PreviewScreen
- General
  - GameIcon
- A separate, independently buildable CSS file for custom icons :tada:
- Latest stable version endpoints for web and client :tada:

### Changed

- Battle
  - BattleTab
    - ColorfulResists
- Challenges
  - ChallengesScreen
- Clan
  - ClanModal
  - ExistingClan
  - JoinClan
- Containers
  - ContainersScreen
  - PossibleRewardsMenu
  - PossibleRewardsScreen
- Entrance
  - EntranceForms
- Friends
  - FriendsScreen
  - InviteScreen
- General
  - CommonContainer
  - CommonSort
  - LoadingScreen
  - Modal
  - NotificatorIcon
  - PlayerContextMenu
  - TopMenu
  - TopPanel
  - XP
- Lobby
  - Announcements
  - BattleSelect
    - BattleMode
    - BattleType
  - Challenges
    - EliteChallenges
  - FooterMenu
  - MatchmakingWaitBlock
  - NewsWindow
  - PlayButton
- Quests
  - ContractsScreen
  - QuestsScreen
- Settings
  - SettingsContent
  - ThemeSettings
- Shop
  - MainScreen
  - PaymentScreen
  - PurchaseScreen
  - SectionMenu
  - ShopWindow
  - SuccessfulPurchase
- All separate `MutationObserver` instances for each module have been replaced with a single global instance to improve performance and reduce memory usage :tada:
- All icons have been sorted

### Removed

- Modificated client files (now in [VibeTO Repository](https://github.com/OrakomoRi/VibeTO))

## [1.9.3] - 2026-03-31

### Changed

- `app.asar` now supports the new client update logic: clicking "Update" in the alert automatically updates the theme (! user has to update app.asar manually to get this feature !)
- Versioning logic reworked: version is now only changed in `package.json` during development; a pre-commit hook propagates it to the required files
- `link` field removed from `stable.json` in the builds branch (deprecated)
- Improved download/update logic on the project website

## [1.9.2] - 2026-03-30

### Added

- Support for all available languages in `Nuntaria` notifications
- New default variables are now automatically merged into existing themes
- User analytics tracking on theme entry

### Changed

- Battle
  - BattleTab
    - TabContainer
- Entrance
  - EntranceForms
  - EntranceLinks
- Settings
  - ThemeSettings

### Fixed

- Entrance
  - EntranceForms (fixed "back" button broken since the last update)
- General
  - PlayerContextMenu (fixed broken animations; fixed destructive buttons not rendering with the correct highlight style)
- Cached theme loading logic

### Removed

- Old scripts that are no longer used

## [1.9.1] - 2026-03-27

### Changed

- Battle
  - BattlePause
- Entrance
  - EntranceForms
  - EntranceLinks
- General
  - Modal
  - Notification
- Quests
  - QuestsScreen
- Settings
  - SettingsContent

## [1.9.0] - 2026-03-10

### Added

- General
  - Notification
- Theme support for game client :tada:
- `Nuntaria` custom notification library integration for theme alerts :tada:

### Changed

- Battle
  - BattlePause
- Challenges
  - ChallengesScreen
- Containers
  - PossibleRewardsScreen
- Entrance
  - EntranceBackground
  - EntranceForms
  - EntranceLinks
- General
  - CheckboxInput
  - CommonContainer
  - LoadingScreen
  - Modal
  - NotificatorIcon
  - ScrollingCards
  - TopMenu
  - TopPanel
- Lobby
  - Announcements
  - BattleSelect
    - BattleType
  - Challenges
    - CommonChallenges
    - EliteChallenges
  - GroupBlock
  - NewsWindow
  - MainMenu
- Quests
  - ContractsScreen
  - QuestsScreen
- Ranks
  - RanksScreen
- Settings
  - ThemeSettings
- Shop
  - MainScreen
  - PaymentScreen
  - PurchaseScreen
  - SectionMenu
  - ShopWindow
  - SuccessfulPurchase
- Unified all themed timers' colors to a single variable for easier theme customization
- Reworked build system and project structure

## [1.8.3] - 2025-12-04

### Added

- General
  - ClientInfo
- Lobby
  - NewbieScreens
- Ranks
  - RanksScreen
- Added some easter eggs :egg:
- `glitchium` library for randomized glitch effects :tada:
- Manual trigger support for auto-build workflow (single commit or date range)

### Changed

- Battle
  - BattlePause
- Challenges
  - ChallengesScreen
- Entrance
  - EntranceForms
  - EntranceLinks
- General
  - CheckboxInput
  - LoadingScreen
  - Modal
  - TopMenu
  - TopPanel
  - XP
- Lobby
  - MainMenu
- Quests
  - QuestsScreen
- Settings
  - ThemeSettings
- Shop
  - MainScreen
  - ShopWindow
- Main userscript now uses nested directory structure for builds (`versions/MAJOR.MINOR.PATCH/VERSION/`)
- Enhanced auto-build workflow with commit range processing
- Improved gallery for the demo website
- Improved resource loading with stable base version extraction
- Renamed source svg images to match `kebab-case` instead of `snake_case`

## [1.8.2] - 2025-10-23

### Changed

- General
  - Modal
- Lobby
  - ChatWindow
- Quests
  - QuestsScreen
- Settings
  - SettingsContent
- Shop
  - PurchaseScreen
- Auto-build and release workflow improvements
- Link to stable.json for userscript updates (now automatically generated and works on vercel)

### Removed

- Userscript incorrect updateURL and downloadURL fields

## [1.8.1] - 2025-10-02

### Added

- Challenges
  - ChallengesScreen

### Changed

- Clan
  - ExistingClan
- Containers
  - PossibleRewardsScreen
- Entrance
  - EntranceForms
- General
  - LoadingScreen
  - Modal
  - NotificatorIcon
- Lobby
  - ChatWindow
- Quests
  - QuestsScreen
- Settings
  - ThemeSettings
- Shop
  - PaymentScreen
  - PurchaseScreen
- Revamped the website design to look more contemporary :tada:

## [1.8.0] - 2025-09-16

### Added

- General
  - RetriationBonus
- Settings
  - SettingsContent
  - ThemeSettings
- New completely custom `svg` theme icon
- Auto-build and release workflow enhancements :tada:
- `Coloris` library for color inputs inside the theme tab
- Variable extraction and injection functionality
- Resource caching and optimization system :tada:

### Changed

- Battle
  - BattleChat
  - BattlePause
- Clan
  - ClanModal
  - ExistingClan
- Containers
  - ContainersOpening
  - ContainersScreen
  - PossibleRewardsMenu
  - PossibleRewardsScreen
- Entrance
  - EntranceForms
- Friends
  - FriendsScreen
  - InviteScreen
- General
  - Dropdown
  - LoadingScreen
  - Modal
  - NotificatorIcon
  - PlayerContextMenu
  - TopMenu
  - TopPanel
  - XP
- Lobby
  - BattleSelect
    - BattleType
  - ChatWindow
  - FooterMenu
  - GroupBlock
  - MainMenu
- Quests
  - ContractsScreen
  - QuestsScreen
- Shop
  - MainScreen
  - PaymentScreen
  - PurchaseScreen
  - SectionMenu
  - ShopWindow
- Variables
- All CSS selectors updated to use single quotes
- `BreeziumSelect` library integration (using the downloaded modules) and styling updates
- Enhanced main userscript with detailed comments and theme handling
- Image optimization and .webp format support
- Improved file name extraction helper script
- Updated links to use 'builds' branch for CSS and JS resources

### Fixed

- Entrance
  - EntranceForms (input selectors)
- General
  - Modal (change creator tag apply button, disabled button styles)
- Theme loading and integration fixes
- Injector logic for theme functionality

## [1.7.2] - 2025-04-01

### Added

- General
  - CheckboxInput
- Lobby
  - GroupBlock
- Shop
  - PaymentScreen

### Changed

- Clan
  - ExistingClan
- Entrance
  - EntranceForms
- General
  - Modal
  - RangeInput
  - TopPanel
- Lobby
  - BattleSelect
    - BattleType
  - MainMenu
  - NewsWindow
- Quests
  - QuestsScreen
- Shop
  - MainScreen
  - PurchaseScreen
  - ShopWindow
- Now when the seasons change, the main userscript will only update the images.

### Fixed

- Entrance
  - EntranceForms (social media buttons)
- General
  - Modal (tooltips, captcha)

---

## [1.7.1] - 2025-03-06

### Added

- From now the script checks if the time of year has changed and, if it has, updates the resources

### Changed

- Clan
  - ExistingClan
- Lobby
  - NewsWindow

---

## [1.7.0] - 2025-02-26

### Added

- Containers
  - PossibleRewardsMenu
- General
  - CommonSort
  - RangeInput
- Shop
  - MainScreen
  - PurchaseScreen
  - SectionMenu
  - SuccessfulPurchase
- `JSON` with stable versions so that auto-updates only occur for stable versions :tada:
- `Logger` class designed for `userscript` logging; supports different logging modes :tada:
- Few new `SVGs`
- Loading screen while modules are loading with progress bar displayed; it also has translations into different languages :tada:
- Missing screenshots/gifs for README of modules
- Namespace for the main userscript
- New way of loading modules; now modules are loaded from a separate `JSON`
- Now the project is linked to my other project: [Breezium](https://github.com/OrakomoRi/Breezium); I create a custom `select` elements using that project
- The theme should now work for test servers as well :tada:

### Changed

- Battle
  - BattleChat
  - BattleTab
    - ColorfulResists
- Clan
  - ClanModal
  - ExistingClan
  - JoinClan
- Containers
  - PossibleRewardsScreen
- Entrance
  - EntranceForms
  - EntranceIcons
  - EntranceLinks
- Friends
  - FriendsScreen
  - InviteScreen
- General
  - CommonContainer
  - LoadingScreen
  - Modal
  - ScrollingCards
  - TopMenu
  - TopPanel
- Lobby
  - BattleSelect
    - BattleType
  - Challenges
    - CommonChallenges
  - ChatWindow
  - NewsWindow
  - PlayButton
- Quests
  - ContractsScreen
  - QuestsScreen
- Variables
- Optimized main userscript
- Optimized all `JS` files of modules
- Some `READMEs` have been updated
- Some `SVGs` were optimized and minified

### Fixed

- Entrance
  - EntranceForms
  - EntranceIcons
- General
  - TopPanel (currency support for shop screen)
- Quests
  - QuestsScreen
- Set default border radius for all hotkeys tooltips blocks

---

## [1.6.1] - 2024-12-20

### Added

- Resource caching

### Changed

- Friends
  - FriendsScreen
- General
  - ScrollingCards
- Lobby
  - Announcements
- Optimized & updated images (added `.webp` format)

---

## [1.6.0] - 2024-08-30

### Added

- First public release of the project! :tada:

### Changed

- Battle
  - BattleChat
- General
  - TopMenu
- Quests
  - ContractsScreen
  - QuestsScreen

### Fixed

- Image loading logic for single modules
- Canvas adding logic for common container

---

## [1.5.0] - 2024-08-12

### Added

- Containers
  - ContainersOpening
  - ContainersScreen
  - PossibleRewardsScreen
- Quests
  - ContractsScreen
  - QuestsScreen
- Logic for new animated wallpapers
- New custom icons
- Screenshots of the standard and theme views :tada:
- Information and/or screenshots in all readme files :tada:
- Logic for loading images by link when loading the Tampermonkey script, followed by auto-conversion to base64

### Changed

- Battle
  - BattleChat
  - BattlePause
  - BattleTab
    - ColorfulResists
    - TabContainer
- Clan
  - ClanModal
  - ExistingClan
  - JoinClan
- Entrance
  - EntranceBackground
  - EntranceForms
  - EntranceIcons
  - EntranceLinks
- Friends
  - FriendsScreen
  - InviteScreen
- General
  - CommonContainer
  - Dropdown
  - LoadingScreen
  - Modal
  - NotificatorIcon
  - PlayerContextMenu
  - ScrollingCards
  - TopMenu
  - TopPanel
  - XP
- Lobby
  - Announcements
  - BattleSelect
    - BattleMode
    - BattleType
  - Challenges
    - CommonChallenges
    - EliteChallenges
  - ChatWindow
  - FooterMenu
  - MainMenu
  - MatchmaikingWaitBlock
  - NewsWindow
  - PlayButton
- Variables
- All `svg` format images are now stored in the `.images/svg/` folder instead of `.images/`
- All used png images are now stored as regular `.png` files in the `.images/png/` folder
- Background for CommonContainer

### Fixed

- Minor fixes to auto-check versions

---

## [1.4.1] - 2024-07-03

### Added

- All source icons

### Changed

- Battle
  - Pause -> BattlePause
  - BattleTab
    - TabContainer
- Clan
  - ClanModal
  - ExistingClan
  - JoinClan
- Entrance
  - EntranceForms
- Friends
  - FriendsScreen
  - InviteScreen
- General
  - CommonContainer
  - Dropdown
  - LoadingScreen
  - Modal
  - NotificatorIcon
  - PlayerContextMenu
  - TopPanel
  - XP
- Lobby
  - Announcements
  - Challenges
    - CommonChallenges
    - EliteChallenges
  - FooterMenu
  - MainMenu
  - MatchmaikingWaitBlock
  - NewsWindow
  - PlayButton
- Variables

### Fixed

- Script's auto-update

---

## [1.4.0] - 2024-06-04

### Added

- Changelog :tada:
- Script's auto-update :tada:

### Changed

- Battle
  - Pause
- Entrance
  - EntranceBackground
  - EntranceForms
  - EntranceLinks
- Friends
  - FriendsScreen
  - InviteScreen
- General
  - Dropdown
  - LoadingScreen
  - NotificatorIcon
  - PlayerContextMenu
  - ScrollingCards
  - TopMenu
  - TopPanel
  - XP
- Lobby
  - ChatWindow
  - MainMenu
  - PlayButton
- Variables
- Background for CommonContainer

---

## [1.3.4] - 2024-05-28

### Changed

- Clan
  - ExistingClan
- Entrance
  - EntranceIcons
  - EntranceLinks
- Friends
  - FriendsScreen
- General
  - LoadingScreen
  - NotificatorIcon
- ProBattles
  - BattleModes -> General/ScrollingCards

---

## [1.3.3] - 2024-05-27

### Added

- ProBattles
  - BattleModes

### Changed

- Battle
  - BattleTab
    - TabContainer
- Battle
  - Pause
- Clan
  - ExistingClan
- Entrance
  - EntranceLinks
- General
  - Dropdown
  - Modal
  - PlayerContextMenu
- Lobby
  - BattleSelect
  - BattleMode
    - BattleType
  - ChatWindow
- Variables

---

## [1.3.2] - 2024-05-24

### Added

- Battle
  - Pause

### Changed

- Lobby
  - Announcements
  - Challenges
    - CommonChallenges
    - EliteChallenges
  - FooterMenu
  - MainMenu
  - MatchmakingWaitBlock
  - PlayButton
- Variables

---

## [1.3.1] - 2024-05-22

### Added

- Lobby
  - MatchmakingWaitBlock

### Changed

- General
  - Dropdown
  - PlayerContextMenu
- Lobby
  - ChatWindow

---

## [1.3.0] - 2024-04-21

### Changed

- Clan
  - ExistingClan
  - JoinClan
- Entrance
  - EntranceLinks
- Friends
  - FriendsScreen
  - InviteScreen
- General
  - CommonContainer
  - Modal
- Lobby
  - FooterMenu
- Variables
- Background for CommonContainer
- Project management (file paths)

---

## [1.2.1] - 2024-03-16

### Changed

- Clan
  - ClanModal
  - ExistingClan
  - JoinClan
- Entrance
  - EntranceBackground
- Variables

---

## [1.2.0] - 2024-03-15

### Added

- Clan
  - ClanModal
  - ExistingClan
  - JoinClan

### Changed

- Battle
  - BattleTab
    - TabContainer
- Entrance
  - EntranceForms
- Friends
  - FriendsScreen
- General
  - Modal
  - TopMenu
  - XP
- Lobby
  - ChatWindow

---

## [1.1.2] - 2024-03-15

### Changed

- Battle
  - BattleTab
    - ColorfulResists
    - TabContainer
- Friends
  - FriendsScreen
- General
  - CommonContainer
  - Modal
  - PlayerContextMenu
- Lobby
  - Challenges
    - CommonChallenges
- Lobby
  - ChatWindow
- Variables

---

## [1.1.1] - 2024-03-12

### Added

- General
  - PlayerContextMenu
- General
  - XP

### Changed

- General
  - CommonContainer
  - NotificatorIcon
- Background for CommonContainer

---

## [1.1.0] - 2024-03-12

### Added

- Friends
  - InviteScreen
- General
  - CommonContainer
- Background for CommonContainer

### Changed

- Battle
  - BattleTab
  - BattleTab/ColorfulResists
- Entrance
  - EntranceForms
  - EntranceIcons
  - EntranceLinks
- Friends
  - FriendsScreen
- General
  - Dropdown
  - LoadingScreen
  - Modal
  - NotificatorIcon
  - TopMenu
  - TopPanel
- Lobby
  - Announcements
  - BattleSelect
    - BattleMode
    - BattleType
  - Challenges
    - CommonChallenges
    - EliteChallenges
  - ChatWindow
  - FooterMenu
  - MainMenu
  - NewsWindow
  - PlayButton
- Variables

### Removed

- NodeJS. Now the project is fully modular :tada:

---

## [1.0.3] - 2024-03-12

### Added

- Friends
  - FriendsScreen
- General
  - TopMenu
- Lobby
  - BattleSelect
    - BattleMode
    - BattleType

### Changed

- General
  - Modal
  - TopPanel
- Lobby
  - Announcements
  - Challenges
    - CommonChallenges
    - EliteChallenges
  - FooterMenu
  - MainMenu
  - PlayButton
- Variables

---

## [1.0.2] - 2024-03-11

### Added

- Lobby
  - Announcements
  - Challenges
    - CommonChallenges
    - EliteChallenges

### Changed

- Entrance
  - EntranceBackground
  - EntranceIcons
- General
  - Modal
  - NotificatorIcon
  - TopPanel
- Lobby
  - ChatWindow
  - FooterMenu
  - NewsWindow
  - PlayButton
- Variables
- Main file of the theme

### Removed

- `JS` files for Lobby/FooterMenu

---

## [1.0.1] - 2024-03-07

### Added

- Lobby
  - ChatWindow
  - NewsWindow

### Changed

- Entrance
  - EntranceLinks
- General
  - LoadingScreen
  - Modal
- Lobby
  - FooterMenu
- Variables
- Path to the folder with additional functions

### Fixed

- Logic for getting current season `getSeason()`

---

## [1.0.0] - 2024-03-06

- NodeJS to combine all `.css` and `.js` together
- Main file of the theme :tada:

### Changed

- Battle
  - ClassedTab
  - ColorfulResists
- Entrance
  - EntranceForms
  - EntranceIcons
  - EntranceLinks
- General
  - LoadingScreen
  - Modal
  - NotificatorIcon
  - TopPanel
- Lobby
  - FooterMenu
  - PlayButton

### Fixed

- Now all `.js` files for theme logic are inside `(function() {})()` to avoid global namespace

---

## [0.0.0] - 2024-03-06

### Added

- Battle
  - BattleChat
  - BattleTab
  - ClassedTab
  - ColorfulResists
- Entrance
  - EntranceBackground
  - EntranceForms
  - EntranceIcons
  - EntranceLinks
- General
  - Dropdown
  - LoadingScreen
  - Modal
  - NotificatorIcon
  - TopPanel
- Lobby
  - FooterMenu
  - MainMenu
  - PlayButton
- Settings
- Shop
- Variables
- Entrance backgrounds
- Play button's background
- Logic for image to base64 conversion from link
- Logic for getting current season
