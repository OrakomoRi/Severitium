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

	// Minimalist 5-segment anatomical wing silhouettes (right side in viewBox 0 0 600 124; mirrored for left)
	// Cleanly separated non-overlapping curved segments so translucent Severitium glass layers stay razor-sharp
	const UP_SEGMENTS = [
		{ p: [[364, 46], [430, 38], [512, 24], [588, 9]], wTop: 5.2, wBot: 6.8 },
		{ p: [[368, 58], [430, 54], [498, 43], [560, 30]], wTop: 4.9, wBot: 6.4 },
		{ p: [[368, 70], [422, 70], [478, 63], [526, 53]], wTop: 4.6, wBot: 5.9 },
		{ p: [[362, 82], [408, 86], [452, 84], [488, 77]], wTop: 4.2, wBot: 5.4 },
		{ p: [[352, 93], [388, 101], [418, 104], [444, 101]], wTop: 3.7, wBot: 4.8 },
	];

	const DOWN_SEGMENTS = [
		{ p: [[362, 24], [424, 19], [504, 40], [584, 78]], wTop: 5.2, wBot: 6.8 },
		{ p: [[366, 38], [424, 38], [490, 59], [552, 94]], wTop: 4.9, wBot: 6.4 },
		{ p: [[366, 52], [418, 56], [470, 77], [516, 107]], wTop: 4.6, wBot: 5.9 },
		{ p: [[360, 66], [404, 73], [444, 93], [478, 116]], wTop: 4.2, wBot: 5.4 },
		{ p: [[350, 79], [382, 89], [410, 106], [434, 120]], wTop: 3.7, wBot: 4.8 },
	];

	const fmt = n => Math.round(n * 10) / 10;

	function evalCubic(pts, t) {
		const [p0, p1, p2, p3] = pts;
		const mt = 1 - t;
		const mt2 = mt * mt;
		const t2 = t * t;
		const x = mt2 * mt * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t2 * t * p3[0];
		const y = mt2 * mt * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t2 * t * p3[1];
		const dx = 3 * mt2 * (p1[0] - p0[0]) + 6 * mt * t * (p2[0] - p1[0]) + 3 * t2 * (p3[0] - p2[0]);
		const dy = 3 * mt2 * (p1[1] - p0[1]) + 6 * mt * t * (p2[1] - p1[1]) + 3 * t2 * (p3[1] - p2[1]);
		const len = Math.hypot(dx, dy) || 1;
		return { x, y, nx: -dy / len, ny: dx / len };
	}

	function segmentEnvelope(t) {
		if (t <= 0) return 0.38;
		if (t >= 1) return 0;
		const swell = Math.sin(Math.pow(t, 0.72) * Math.PI);
		return Math.max(0, (0.38 * (1 - t) + 0.92 * swell) * Math.pow(1 - t, 0.22));
	}

	/** Build one flat, clean Severitium glass feather silhouette with soft inner fade and crisp leading edge. */
	function buildSegmentMarkup(spec, index) {
		const steps = 16;
		const upper = [];
		const lower = [];

		for (let i = 0; i <= steps; i += 1) {
			const t = i / steps;
			const { x, y, nx, ny } = evalCubic(spec.p, t);
			const env = segmentEnvelope(t);
			upper.push([fmt(x - nx * spec.wTop * env), fmt(y - ny * spec.wTop * env)]);
			lower.push([fmt(x + nx * spec.wBot * env), fmt(y + ny * spec.wBot * env)]);
		}

		const toPath = pts => pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x} ${y}`).join('');
		const shapePath = `${toPath(upper)}L${lower.slice().reverse().map(([x, y]) => `${x} ${y}`).join('L')}Z`;
		const edgePath = toPath(upper);
		const [ox, oy] = spec.p[0];

		return (
			`<g class="sv-wing-tier sv-wing-tier-${index + 1}" style="transform-origin:${ox}px ${oy}px">` +
				`<path class="sv-wing-fill" d="${shapePath}"/>` +
				`<path class="sv-wing-edge" d="${edgePath}"/>` +
			`</g>`
		);
	}

	function buildWingPairMarkup(segments, groupClass) {
		const rightHalf = segments.map(buildSegmentMarkup).join('');
		return (
			`<g class="${groupClass}">` +
				`<g class="sv-wing-side sv-wing-right">${rightHalf}</g>` +
				`<g class="sv-wing-side sv-wing-left" transform="translate(600 0) scale(-1 1)">${rightHalf}</g>` +
			`</g>`
		);
	}

	const EMBLEM_SVG_MARKUP =
		`<svg class="${EMBLEM_CLASS}" viewBox="0 0 600 124" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">` +
			`<defs>` +
				`<linearGradient id="sv-wing-fill-grad" x1="350" y1="0" x2="590" y2="0" gradientUnits="userSpaceOnUse">` +
					`<stop offset="0%" stop-color="var(--sv-wing-color)" stop-opacity="0.03"/>` +
					`<stop offset="45%" stop-color="var(--sv-wing-color)" stop-opacity="0.18"/>` +
					`<stop offset="100%" stop-color="var(--sv-wing-color)" stop-opacity="0.28"/>` +
				`</linearGradient>` +
				`<linearGradient id="sv-wing-stroke-grad" x1="350" y1="0" x2="590" y2="0" gradientUnits="userSpaceOnUse">` +
					`<stop offset="0%" stop-color="var(--sv-wing-color)" stop-opacity="0.06"/>` +
					`<stop offset="38%" stop-color="var(--sv-wing-color)" stop-opacity="0.38"/>` +
					`<stop offset="100%" stop-color="var(--sv-wing-color)" stop-opacity="0.65"/>` +
				`</linearGradient>` +
			`</defs>` +
			buildWingPairMarkup(UP_SEGMENTS, 'sv-wings-up') +
			buildWingPairMarkup(DOWN_SEGMENTS, 'sv-wings-down') +
		`</svg>`;

	const resultWatcher = createRuleWatcher({
		values: [...RESULT_COLOR_MAP.keys()],
		properties: ['color'],
	});

	function ensureEmblem(header) {
		const host = header.querySelector(FLASHLIGHT_SELECTOR);
		if (!host || host.querySelector(`.${EMBLEM_CLASS}`)) return;
		host.insertAdjacentHTML('afterbegin', EMBLEM_SVG_MARKUP);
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
