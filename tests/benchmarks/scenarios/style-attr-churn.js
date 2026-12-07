import { createStandardRunner } from './_measure.js';

async function setup(urls) {
	const { watchElement } = await import(urls.mutationUrl);
	const { continuousClearInlineStyle } = await import(urls.inlineUrl);
	const { flushMutationFrame } = await import(urls.domUrl);

	continuousClearInlineStyle('.t-qty', ['color', 'margin-top']);
	for (let i = 0; i < 4; i += 1) {
		watchElement(`.t-style-extra-${i}`, () => {});
	}
	await flushMutationFrame();
	return { ok: true };
}

async function measure(urls) {
	const { createCardGrid, createNoiseContainer, flushMutationFrame } = await import(urls.domUrl);

	const grid = createCardGrid(200);
	const t0 = performance.now();

	document.body.appendChild(grid);
	await flushMutationFrame();

	const qtys = grid.querySelectorAll('.t-qty');
	const clearedMount = [...qtys].every(el => el.style.color === '' && el.style.marginTop === '');

	for (const el of qtys) {
		el.style.color = 'rgb(255, 0, 0)';
		el.style.marginTop = '12px';
	}
	await flushMutationFrame();
	const clearedReapply = [...qtys].every(el => el.style.color === '' && el.style.marginTop === '');

	grid.remove();
	await flushMutationFrame();

	const noise = createNoiseContainer(300, 't-noise-after');
	document.body.appendChild(noise);
	await flushMutationFrame();
	noise.remove();
	await flushMutationFrame();

	const frameMs = performance.now() - t0;

	return {
		ok: clearedMount && clearedReapply,
		frameMs,
		details: `mountCleared=${clearedMount}, reapplyCleared=${clearedReapply}`,
	};
}

const runner = createStandardRunner({ setup, measure });

export const styleAttrChurnScenario = {
	id: 'style-attr-churn',
	title: 'Style Attr Churn (200 targets)',
	description: 'Mount 200 inline-styled nodes, re-apply styles, unmount, then churn 300 unrelated nodes.',
	requiredModules: [
		'src/libs/modules/MutationHandler/MutationHandler.js',
		'src/libs/modules/InlineStyleRemover/InlineStyleRemover.js',
	],
	...runner,
};
