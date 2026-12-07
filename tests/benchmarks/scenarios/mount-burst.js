import { createStandardRunner } from './_measure.js';

async function setup(urls) {
	const { watchElement } = await import(urls.mutationUrl);
	const { flushMutationFrame } = await import(urls.domUrl);

	for (let i = 0; i < 6; i += 1) {
		watchElement(`.t-unused-${i}`, () => {});
	}

	watchElement('.t-card', el => {
		el.dataset.cardSeen = '1';
	});
	watchElement('.t-card > .t-head > .t-badge', el => {
		el.dataset.badgeSeen = '1';
	});
	watchElement('.t-dot, .t-dot > div', el => {
		el.dataset.dotSeen = '1';
	});
	watchElement('.t-body', el => {
		el.dataset.bodySeen = '1';
	}, { attributeFilter: [] });
	watchElement('.t-head', el => {
		el.dataset.headSeen = '1';
	}, { attributeFilter: [] });
	watchElement('.t-extra-target', el => {
		el.dataset.extra = '1';
	});

	await flushMutationFrame();
	return { ok: true };
}

async function measure(urls) {
	const { createCardGrid, flushMutationFrame } = await import(urls.domUrl);

	const grid = createCardGrid(1000);
	const t0 = performance.now();
	document.body.appendChild(grid);
	await flushMutationFrame();
	const frameMs = performance.now() - t0;

	const cardsTagged = grid.querySelectorAll('.t-card[data-card-seen="1"]').length;
	const badgesTagged = grid.querySelectorAll('.t-badge[data-badge-seen="1"]').length;

	return {
		ok: cardsTagged === 1000 && badgesTagged === 1000,
		frameMs,
		details: `cards=${cardsTagged}/1000, badges=${badgesTagged}/1000`,
	};
}

const runner = createStandardRunner({ setup, measure });

export const mountBurstScenario = {
	id: 'mount-burst',
	title: 'Mount Burst (1,000 cards)',
	description: 'Insert 1,000 6-node cards into the DOM under 12 registered watchElement rules.',
	requiredModules: ['src/libs/modules/MutationHandler/MutationHandler.js'],
	...runner,
};
