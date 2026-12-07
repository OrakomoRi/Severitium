import { createStandardRunner } from './_measure.js';

async function setup(urls) {
	const { createDynamicStyleSheet } = await import(urls.domUrl);
	const dynSheet = createDynamicStyleSheet();
	window.__benchStyleSheet = dynSheet;

	const container = document.createElement('div');
	container.className = 't-rule-scope';
	const frag = document.createDocumentFragment();
	for (let i = 0; i < 500; i += 1) {
		const el = document.createElement('div');
		el.className = `t-scoped-item k-gen-${i % 100}`;
		frag.appendChild(el);
	}
	container.appendChild(frag);
	document.body.appendChild(container);
	return { ok: true };
}

async function measure(urls) {
	const { createRuleWatcher } = await import(urls.interceptorUrl);
	const inspector = await import(urls.inspectorUrl);
	const { insertRule } = window.__benchStyleSheet;
	const elements = document.querySelectorAll('.t-scoped-item');

	const t0 = performance.now();
	const watchers = [
		createRuleWatcher({ values: ['rgb(10, 20, 30)', 'rgb(20, 30, 40)'] }),
		createRuleWatcher({ values: ['rgb(30, 40, 50)', 'rgb(40, 50, 60)'] }),
		createRuleWatcher({ values: ['rgb(50, 60, 70)', 'rgb(60, 70, 80)'] }),
		createRuleWatcher({ values: ['rgb(70, 80, 90)'] }),
		createRuleWatcher({ values: ['rgb(80, 90, 100)'], properties: ['color'] }),
	];

	for (let i = 0; i < 300; i += 1) {
		const mod = i % 10;
		const palette = (mod + 1) * 10;
		if (i % 7 === 0) {
			insertRule(`.k-gen-${i} { color: rgb(80, 90, 100); }`);
		} else {
			insertRule(`.k-gen-${i} { background-color: rgb(${palette}, ${palette + 10}, ${palette + 20}); }`);
		}
	}

	let hits = 0;
	for (const el of elements) {
		for (const watcher of watchers) {
			if (watcher.resolveElement(el)) {
				hits += 1;
				break;
			}
		}
	}

	let inspectorHits = 0;
	if (typeof inspector.elementHasStyleRule === 'function') {
		for (let i = 0; i < 200; i += 1) {
			if (inspector.elementHasStyleRule(elements[i], { value: 'rgb(10, 20, 30)' })) {
				inspectorHits += 1;
			}
		}
	}

	let scopedCount = 0;
	inspector.findElementsByStyleRule({
		scope: '.t-scoped-item',
		properties: ['background-color'],
		value: 'rgb(10, 20, 30)',
		callback: () => {
			scopedCount += 1;
		},
	});

	for (const watcher of watchers) watcher.destroy();
	const frameMs = performance.now() - t0;

	return {
		ok: hits > 0 && scopedCount > 0,
		frameMs,
		details: `resolved=${hits}/500, inspectorHits=${inspectorHits}, scoped=${scopedCount}`,
	};
}

const runner = createStandardRunner({ setup, measure });

export const styleRulesScenario = {
	id: 'style-rules',
	title: 'Style Rules (300 rules, 500 nodes)',
	description: 'Track 300 dynamic CSS rules across 5 rule watchers and inspect 500 elements.',
	requiredModules: [
		'src/libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js',
		'src/libs/modules/StyleRuleInspector/StyleRuleInspector.js',
	],
	...runner,
};
