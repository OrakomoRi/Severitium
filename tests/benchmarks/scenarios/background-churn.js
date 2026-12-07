import { createStandardRunner } from './_measure.js';

async function setup(urls) {
	const { watchElement } = await import(urls.mutationUrl);
	const { continuousClearInlineStyle } = await import(urls.inlineUrl);
	const { createNoiseContainer, flushMutationFrame } = await import(urls.domUrl);

	for (let i = 0; i < 10; i += 1) {
		watchElement(`.t-screen-${i}`, el => {
			el.dataset.screenTag = String(i);
		});
	}
	watchElement('.t-screen-appear', el => {
		el.dataset.appearTag = '1';
	}, { attributeFilter: [] });
	continuousClearInlineStyle('.t-absent-qty', ['color', 'margin-top']);

	const noiseRoot = createNoiseContainer(400, 't-noise');
	document.body.appendChild(noiseRoot);
	await flushMutationFrame();
	return { ok: true };
}

async function measure(urls) {
	const { flushMutationFrame } = await import(urls.domUrl);
	const noiseRoot = document.querySelector('.t-noise-root');
	const items = noiseRoot.children;

	const t0 = performance.now();
	for (let frame = 0; frame < 5; frame += 1) {
		for (let i = 0; i < items.length; i += 1) {
			items[i].classList.toggle('is-tick-a');
		}
		const batch = [];
		for (let j = 0; j < 100; j += 1) {
			const leaf = document.createElement('span');
			leaf.className = 't-leaf';
			noiseRoot.appendChild(leaf);
			batch.push(leaf);
		}
		await flushMutationFrame();
		for (const leaf of batch) leaf.remove();
		await flushMutationFrame();
	}
	const frameMs = performance.now() - t0;

	return {
		ok: items.length === 400,
		frameMs,
		details: `noiseItems=${items.length}, frames=5`,
	};
}

const runner = createStandardRunner({ setup, measure });

export const backgroundChurnScenario = {
	id: 'background-churn',
	title: 'Background Churn (HUD noise)',
	description: '2,000 unrelated class flips and 500 leaf add/remove cycles with 12 inactive watchers.',
	requiredModules: [
		'src/libs/modules/MutationHandler/MutationHandler.js',
		'src/libs/modules/InlineStyleRemover/InlineStyleRemover.js',
	],
	...runner,
};
