import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const BUTTON_SELECTOR = '.TanksPartComponentStyle-tankPartUpgrades .SquarePriceButtonComponentStyle-commonBlockButton';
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

	function tagButton(el) {
		const raw = buttonWatcher.resolveElement(el);
		let state = raw ? BUTTON_STATE_MAP.get(raw) : '';
		if (state === 'rank') {
			const icon = el.querySelector('[class*="backgroundimage"i]');
			if (icon && lockIconWatcher.resolveElement(icon)) state = 'rank-lock';
		}
		if (el.getAttribute('data-state') !== state) {
			el.setAttribute('data-state', state);
		}
	}

	buttonWatcher.onInsert(({ selector }) => {
		if (selector.includes(':')) return;
		try {
			for (const el of document.querySelectorAll(BUTTON_SELECTOR)) {
				if (el.matches(selector)) tagButton(el);
			}
		} catch (e) {
			// invalid selector — skip
		}
	});

	lockIconWatcher.onInsert(({ selector }) => {
		if (selector.includes(':')) return;
		try {
			for (const btn of document.querySelectorAll(`${BUTTON_SELECTOR}[data-state="rank"]`)) {
				const icon = btn.querySelector('[class*="backgroundimage"i]');
				if (icon && icon.matches(selector)) btn.setAttribute('data-state', 'rank-lock');
			}
		} catch (e) {
			// invalid selector — skip
		}
	});

	watchElement(BUTTON_SELECTOR, tagButton);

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

	nextTierWatcher.onInsert(({ selector }) => {
		if (selector.includes(':')) return;
		try {
			for (const el of document.querySelectorAll(NEXT_TIER_SELECTOR)) {
				if (el.matches(selector) && el.getAttribute('data-state') !== 'next-mod') {
					el.setAttribute('data-state', 'next-mod');
				}
			}
		} catch (e) {
			// invalid selector — skip
		}
	});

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

	dotWatcher.onInsert(({ selector }) => {
		if (selector.includes(':')) return;
		try {
			for (const el of document.querySelectorAll(`${DOT_SELECTOR}, ${DOT_SELECTOR} > div`)) {
				if (!el.firstElementChild && el.matches(selector)) tagDotNode(el);
			}
		} catch (e) {
			// invalid selector — skip
		}
	});

	watchElement(`${DOT_SELECTOR}, ${DOT_SELECTOR} > div`, tagDot);
})();
