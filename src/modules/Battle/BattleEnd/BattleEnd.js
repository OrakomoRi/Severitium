import { own } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const HEADER_SELECTOR = '.BattleResultHeaderComponentStyle-descriptionVictory';
	const RESULT_TEXT_SELECTOR = `${HEADER_SELECTOR} > .BattleResultHeaderComponentStyle-resultText`;
	const FLASHLIGHT_SELECTOR = ':scope > .BattleResultHeaderComponentStyle-flashLight';
	const EMBLEM_CLASS = 'sv-battleend-emblem';

	// Distinct game resultText colors from BattleResultHeaderComponent (DM uses white and is resolved below)
	const RESULT_COLOR_MAP = new Map([
		['rgb(0, 212, 255)', 'victory'],
		['rgb(254, 102, 102)', 'defeat'],
		['rgb(191, 213, 255)', 'draw'],
		['rgb(162, 255, 106)', 'spectator'],
	]);

	// 45-degree chamfered angular louver wing-bars (right half in viewBox 0 0 620 120; mirrored for left)
	// Victory ascends, defeat descends, and draw/spectator holds neutral horizontal symmetry
	const UP_LOUVERS = [
		{ x0: 382, y0: 40, x1: 604, y1: 14, h: 11, cut: 10 },
		{ x0: 388, y0: 54, x1: 576, y1: 33, h: 10, cut: 9 },
		{ x0: 388, y0: 68, x1: 544, y1: 52, h: 9.5, cut: 8 },
		{ x0: 382, y0: 82, x1: 506, y1: 71, h: 8.5, cut: 7 },
		{ x0: 372, y0: 95, x1: 462, y1: 89, h: 7.5, cut: 6 },
	];

	const DOWN_LOUVERS = [
		{ x0: 382, y0: 26, x1: 602, y1: 54, h: 11, cut: 10 },
		{ x0: 388, y0: 41, x1: 574, y1: 69, h: 10, cut: 9 },
		{ x0: 388, y0: 56, x1: 542, y1: 84, h: 9.5, cut: 8 },
		{ x0: 382, y0: 71, x1: 504, y1: 97, h: 8.5, cut: 7 },
		{ x0: 372, y0: 86, x1: 460, y1: 108, h: 7.5, cut: 6 },
	];

	const FLAT_LOUVERS = [
		{ x0: 384, y0: 30, x1: 562, y1: 30, h: 9, cut: 8 },
		{ x0: 388, y0: 45, x1: 590, y1: 45, h: 10, cut: 9 },
		{ x0: 390, y0: 61, x1: 598, y1: 61, h: 10, cut: 9 },
		{ x0: 388, y0: 77, x1: 568, y1: 77, h: 9, cut: 8 },
		{ x0: 382, y0: 92, x1: 520, y1: 92, h: 8, cut: 7 },
	];

	function buildLouverMarkup(spec, index) {
		const { x0, y0, x1, y1, h, cut } = spec;
		const points = `${x0},${y0} ${x1},${y1} ${x1 - cut},${y1 + h} ${x0 - 4},${y0 + h}`;
		const edgePath = `M${x0} ${y0}L${x1} ${y1}`;
		const cy = y0 + h / 2;

		return (
			`<g class="sv-wing-tier sv-wing-tier-${index + 1}" style="transform-origin:${x0}px ${cy}px">` +
				`<polygon class="sv-wing-fill" points="${points}"/>` +
				`<path class="sv-wing-edge" d="${edgePath}"/>` +
			`</g>`
		);
	}

	function buildWingPairMarkup(louvers, groupClass) {
		const rightHalf = louvers.map(buildLouverMarkup).join('');
		return (
			`<g class="${groupClass}">` +
				`<g class="sv-wing-side sv-wing-right">${rightHalf}</g>` +
				`<g class="sv-wing-side sv-wing-left" transform="translate(620 0) scale(-1 1)">${rightHalf}</g>` +
			`</g>`
		);
	}

	const EMBLEM_SVG_MARKUP =
		`<svg class="${EMBLEM_CLASS}" viewBox="0 0 620 120" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">` +
			`<defs>` +
				`<linearGradient id="sv-wing-fill-grad" x1="368" y1="0" x2="606" y2="0" gradientUnits="userSpaceOnUse">` +
					`<stop offset="0%" stop-color="var(--sv-wing-color)" stop-opacity="0.03"/>` +
					`<stop offset="45%" stop-color="var(--sv-wing-color)" stop-opacity="0.16"/>` +
					`<stop offset="100%" stop-color="var(--sv-wing-color)" stop-opacity="0.28"/>` +
				`</linearGradient>` +
				`<linearGradient id="sv-wing-stroke-grad" x1="368" y1="0" x2="606" y2="0" gradientUnits="userSpaceOnUse">` +
					`<stop offset="0%" stop-color="var(--sv-wing-color)" stop-opacity="0.08"/>` +
					`<stop offset="40%" stop-color="var(--sv-wing-color)" stop-opacity="0.45"/>` +
					`<stop offset="100%" stop-color="var(--sv-wing-color)" stop-opacity="0.78"/>` +
				`</linearGradient>` +
			`</defs>` +
			buildWingPairMarkup(UP_LOUVERS, 'sv-wings-up') +
			buildWingPairMarkup(DOWN_LOUVERS, 'sv-wings-down') +
			buildWingPairMarkup(FLAT_LOUVERS, 'sv-wings-flat') +
		`</svg>`;

	const resultWatcher = createRuleWatcher({
		values: [...RESULT_COLOR_MAP.keys()],
		properties: ['color'],
	});

	function ensureEmblem(header) {
		const host = header.querySelector(FLASHLIGHT_SELECTOR);
		if (!host || host.querySelector(`.${EMBLEM_CLASS}`)) return;
		host.insertAdjacentHTML('afterbegin', EMBLEM_SVG_MARKUP);
		own(host.firstElementChild);
	}

	function resolveResult(resultText) {
		const raw = resultWatcher.resolveElement(resultText);
		if (raw) return RESULT_COLOR_MAP.get(raw) || '';

		const place = resultText.textContent?.match(/\d+/);
		if (!place) return '';

		return place[0] === '1' ? 'victory' : 'draw';
	}

	function tagHeader(resultText) {
		const header = resultText.closest(HEADER_SELECTOR);
		if (!header) return;

		ensureEmblem(header);

		const next = resolveResult(resultText);
		if (header.getAttribute('data-result') !== next) {
			if (next) header.setAttribute('data-result', next);
			else header.removeAttribute('data-result');
		}
	}

	bindInsert(resultWatcher, RESULT_TEXT_SELECTOR, tagHeader);
	watchElement(RESULT_TEXT_SELECTOR, tagHeader);
})();
