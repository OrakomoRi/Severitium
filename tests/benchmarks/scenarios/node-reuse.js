import { createStandardRunner } from './_measure.js';

async function setup(urls) {
	const { watchElement } = await import(urls.mutationUrl);
	const { createCardGrid, flushMutationFrame, settleFrames } = await import(urls.domUrl);

	watchElement('.t-card', el => {
		el.dataset.cardSeen = '1';
	});
	watchElement('.t-card > .t-head > .t-badge', el => {
		const rarity = el.classList.contains('is-legendary') ? 'legendary' : 'common';
		const card = el.closest('.t-card');
		if (card && card.dataset.rarity !== rarity) card.dataset.rarity = rarity;
	});
	watchElement('.t-dot, .t-dot > div', () => {});
	watchElement('.t-unused-reuse', () => {});

	const grid = createCardGrid(400);
	document.body.appendChild(grid);
	await flushMutationFrame();
	await settleFrames(1);
	return { ok: true };
}

async function measure(urls) {
	const { flushMutationFrame } = await import(urls.domUrl);
	const badges = document.querySelectorAll('.t-card > .t-head > .t-badge');

	const t0 = performance.now();
	for (let i = 0; i < badges.length; i += 1) {
		const badge = badges[i];
		badge.classList.remove('is-common');
		badge.classList.add('is-legendary');
		if (i < 100) {
			badge.classList.toggle('is-flash');
			badge.classList.toggle('is-flash');
		}
	}
	await flushMutationFrame();
	const frameMs = performance.now() - t0;

	const updatedCards = document.querySelectorAll('.t-card[data-rarity="legendary"]').length;
	return {
		ok: updatedCards === 400,
		frameMs,
		details: `updated=${updatedCards}/400`,
	};
}

const runner = createStandardRunner({ setup, measure });

export const nodeReuseScenario = {
	id: 'node-reuse',
	title: 'Node Reuse (400 badge swaps)',
	description: 'Mutate watched child badge classes across 400 pre-mounted cards with same-frame flips.',
	requiredModules: ['src/libs/modules/MutationHandler/MutationHandler.js'],
	...runner,
};
