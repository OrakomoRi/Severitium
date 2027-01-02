import { own } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const nicknameSelector = '.UserInfoContainerStyle-containerProgressMainScreen > div:nth-child(1) span';
	const SIMPLE_CLASS_RE = /^\.[\w-]+$/;

	const GROUP_STATE_MAP = new Map([
		['rgb(255, 204, 0)', 'leader'],
		['rgb(118, 255, 51)', 'ready'],
		['rgb(0, 212, 255)', 'battle'],
		['rgba(191, 212, 255, 0.5)', 'offline'],
		['rgb(191, 212, 255, 0.5)', 'offline'],
	]);

	const SLOT_COLOR_VAR = {
		leader: 'var(--severitium-main-color)',
		ready: 'var(--severitium-green-color)',
		battle: 'var(--severitium-light-blue-color)',
	};

	const existingMirrorStyle = document.querySelector('style[data-severitium="group-slots"]');
	const mirrorStyle = existingMirrorStyle || document.createElement('style');
	mirrorStyle.dataset.severitiumMirror = '1';
	own(mirrorStyle);
	if (!existingMirrorStyle) {
		mirrorStyle.setAttribute('data-severitium', 'group-slots');
		document.head.appendChild(mirrorStyle);
	}

	const mirroredSelectors = new Set();
	const colorBySelector = new Map();

	/**
	 * Injects scoped CSS custom-property rules for a discovered group slot `.ksc-*` class synchronously,
	 * avoiding frame-delayed DOM attribute updates and color transitions when mounting or switching screens.
	 *
	 * @param {string} selector - Simple class selector (e.g. `.ksc-59`)
	 * @param {string} state - Resolved slot state (`leader`, `ready`, `battle`, `offline`)
	 */
	function mirrorGroupRule(selector, state) {
		if (!SIMPLE_CLASS_RE.test(selector) || state === 'offline' || mirroredSelectors.has(selector)) return;
		const colorVar = SLOT_COLOR_VAR[state];
		if (!colorVar || !mirrorStyle.sheet) return;

		mirroredSelectors.add(selector);

		const rules = [
			`.UserGroupTitleButtonComponentStyle-commonUserIconsBlockGroup > ${selector} { --sv-group-slot-color: ${colorVar}; }`,
			`.UserGroupTitleButtonComponentStyle-commonUserIconsBlockGroup:has(> ${selector}) { --sv-group-offline-color: var(--severitium-gray-color); --sv-group-offline-hover-color: var(--severitium-light-gray-color); }`,
		];

		if (state === 'ready') {
			rules.push(
				`body:has(.UserGroupTitleButtonComponentStyle-commonUserIconsBlockGroup > ${selector}:nth-of-type(2)) .InvitationWindowsComponentStyle-commonItem > div:nth-of-type(2) > div:nth-of-type(1) > div { background-color: var(--severitium-green-color); }`,
			);
		} else if (state === 'battle') {
			rules.push(
				`body:has(.UserGroupTitleButtonComponentStyle-commonUserIconsBlockGroup > ${selector}:nth-of-type(1)) .InvitationWindowsComponentStyle-commonItem > div:nth-of-type(1) > div:nth-of-type(1) > div { background-color: var(--severitium-light-blue-color); }`,
				`body:has(.UserGroupTitleButtonComponentStyle-commonUserIconsBlockGroup > ${selector}:nth-of-type(2)) .InvitationWindowsComponentStyle-commonItem > div:nth-of-type(2) > div:nth-of-type(1) > div { background-color: var(--severitium-light-blue-color); }`,
			);
		}

		for (const rule of rules) {
			mirrorStyle.sheet.insertRule(rule, mirrorStyle.sheet.cssRules.length);
		}
	}

	// Register color watcher before mask watcher so StyleRuleInterceptor notifies both in order on the same rule.
	const groupColorWatcher = createRuleWatcher({
		values: [...GROUP_STATE_MAP.keys()],
		properties: ['background-color'],
	});

	const groupMaskWatcher = createRuleWatcher({
		values: ['groupUser'],
		properties: ['mask-image', '-webkit-mask-image'],
	});

	groupColorWatcher.onInsert(({ selector, value }) => {
		const state = GROUP_STATE_MAP.get(value);
		if (state) colorBySelector.set(selector, state);
	});

	groupMaskWatcher.onInsert(({ selector }) => {
		const state = colorBySelector.get(selector);
		if (state) mirrorGroupRule(selector, state);
	});

	// Mirror any pre-existing group slot rules already present before listeners were attached.
	for (const sheet of document.styleSheets) {
		let rules;
		try {
			rules = sheet.cssRules;
		} catch (e) {
			continue;
		}
		for (const rule of rules) {
			if (!rule.selectorText || !rule.style || !SIMPLE_CLASS_RE.test(rule.selectorText)) continue;
			const mask = rule.style.getPropertyValue('mask-image') || rule.style.getPropertyValue('-webkit-mask-image');
			if (!mask || !mask.includes('groupUser')) continue;
			const bg = rule.style.getPropertyValue('background-color');
			if (!bg) continue;
			for (const [token, state] of GROUP_STATE_MAP) {
				if (bg.includes(token)) {
					colorBySelector.set(rule.selectorText, state);
					mirrorGroupRule(rule.selectorText, state);
					break;
				}
			}
		}
	}

	const isTestServer = /(^|\.)[^.]*test[^.]*\.(?:[^.]+\.)?(tankionline\.com|3dtank\.com)$/i.test(window.location?.hostname || '');
	let lastNick = null;

	/** Announce the player's nickname, without the clan tag, through `severitium:nickname` when it changes. */
	function handleNickname(span) {
		const nick = span.textContent.trim().replace(/^\[.*?\]\s*/, '');
		if (!nick || nick === lastNick) return;
		lastNick = nick;
		window.dispatchEvent(new CustomEvent('severitium:nickname', { detail: { nick } }));
	}

	function checkNickname() {
		const span = document.querySelector(nicknameSelector);
		if (span) handleNickname(span);
	}

	if (!isTestServer) {
		onMutation(mutations => {
			for (const { addedNodes } of mutations) {
				for (const node of addedNodes) {
					if (node.nodeType !== Node.ELEMENT_NODE) continue;
					if (node.matches(nicknameSelector) || node.querySelector(nicknameSelector)) checkNickname();
				}
			}
		});

		checkNickname();
	}
})();