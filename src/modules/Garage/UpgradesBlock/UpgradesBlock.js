import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const BUTTON_SELECTOR = '.TanksPartComponentStyle-tankPartUpgrades .SquarePriceButtonComponentStyle-commonBlockButton';
	// The action icon, as UpgradesBlock.css addresses it; the price coin sits deeper and is not matched
	const ICON_IN_BUTTON = '> div > [class*="backgroundimage"i]';
	const BUTTON_ICON_SELECTOR = `${BUTTON_SELECTOR} ${ICON_IN_BUTTON}`;
	const NEXT_TIER_SELECTOR = '.TanksPartComponentStyle-tankPartUpgrades .TanksPartComponentStyle-nameUpgradeable + .TanksPartComponentStyle-nameUpgradeable';
	const DOT_SELECTOR = '.TanksPartComponentStyle-tankPartUpgrades > div > div:has(.TanksPartComponentStyle-nameUpgradeable) + div > div';

	// Order matters: gradient/border/shadow states must be checked before base background colors
	const BUTTON_STATE_MAP = new Map([
		['50% 0%, rgba(118, 255, 51', 'equipped'],
		['50% 100%, rgba(118, 255, 51', 'completed'],
		['rgba(0, 212, 255, 0.25)', 'rank'],
		['rgba(255, 255, 255, 0.25)', 'locked'],
		['rgba(255, 255, 255, 0.1)', 'disabled'],
		['rgb(255, 102, 102)', 'ruby'],
		['rgb(0, 212, 255)', 'crystal'],
		['rgb(255, 204, 0)', 'tancoin'],
		['rgb(118, 255, 51)', 'equip'],
		['rgba(191, 213, 255, 0.25)', 'unequip'],
	]);

	const buttonWatcher = createRuleWatcher({
		values: [...BUTTON_STATE_MAP.keys()],
		properties: ['background-image', 'background-color', 'box-shadow'],
	});

	const lockIconWatcher = createRuleWatcher({
		values: ['smallLockIcon'],
		properties: ['background-image'],
	});

	// The single place that decides a button's state; every trigger below only asks it to recompute
	function tagButton(el) {
		const raw = buttonWatcher.resolveElement(el);
		let state = raw ? BUTTON_STATE_MAP.get(raw) : '';
		if (state === 'rank') {
			const icon = el.querySelector(`:scope ${ICON_IN_BUTTON}`);
			if (icon && lockIconWatcher.resolveElement(icon)) state = 'rank-lock';
		}
		if (el.getAttribute('data-state') !== state) {
			el.setAttribute('data-state', state);
		}
	}

	function tagButtonOfIcon(icon) {
		const button = icon.parentElement?.parentElement;
		if (button?.matches(BUTTON_SELECTOR)) tagButton(button);
	}

	bindInsert(buttonWatcher, BUTTON_SELECTOR, tagButton);
	bindInsert(lockIconWatcher, BUTTON_ICON_SELECTOR, tagButtonOfIcon);

	watchElement(BUTTON_SELECTOR, tagButton);
	// The icon can be swapped or re-classed while the button's own class stays the same (rank <-> rank-lock)
	watchElement(BUTTON_ICON_SELECTOR, tagButtonOfIcon);

	const nextTierWatcher = createRuleWatcher({
		values: ['rgb(255, 204, 0)'],
		properties: ['color'],
	});

	function tagNextTier(el) {
		const state = nextTierWatcher.resolveElement(el) ? 'next-mod' : 'next-level';
		if (el.getAttribute('data-state') !== state) {
			el.setAttribute('data-state', state);
		}
	}

	bindInsert(nextTierWatcher, NEXT_TIER_SELECTOR, tagNextTier);

	watchElement(NEXT_TIER_SELECTOR, tagNextTier);

	const DOT_STATE_MAP = new Map([
		['rgba(118, 255, 51, 0.25)', 'unfilled'],
		['rgba(116, 186, 61, 0.25)', 'unfilled'],
		['rgb(118, 255, 51)', 'active'],
		['rgb(255, 255, 255)', 'filled'],
		['rgb(255, 204, 0)', 'purchase'],
	]);

	const dotWatcher = createRuleWatcher({
		values: [...DOT_STATE_MAP.keys()],
		properties: ['background-color'],
	});

	function tagDotNode(el) {
		const val = dotWatcher.resolveElement(el);
		const state = val ? DOT_STATE_MAP.get(val) : '';
		if (el.getAttribute('data-state') !== state) {
			el.setAttribute('data-state', state);
		}
	}

	function tagDot(el) {
		if (!el.firstElementChild) {
			tagDotNode(el);
			return;
		}
		if (el.getAttribute('data-state') !== 'parent') {
			el.setAttribute('data-state', 'parent');
		}
		for (const child of el.children) {
			if (!child.firstElementChild) tagDotNode(child);
		}
	}

	bindInsert(dotWatcher, `${DOT_SELECTOR}, ${DOT_SELECTOR} > div`, el => {
		if (!el.firstElementChild) tagDotNode(el);
	});

	watchElement(`${DOT_SELECTOR}, ${DOT_SELECTOR} > div`, tagDot);
})();
