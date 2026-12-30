import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { setupSuite } from './helpers.js';

const MODULE_PATH = 'src/libs/modules/StyleRuleInspector/StyleRuleInspector.js';
const suite = setupSuite();

describe('StyleRuleInspector — behavioral contracts', () => {
	it('matches simple class and compound rules via elementHasStyleRule with like/exact/case sensitivity', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const modUrl = moduleUrl;
			const hasExport = await sandbox.evaluate(async url => {
				const mod = await import(url);
				return typeof mod.elementHasStyleRule === 'function';
			}, modUrl);
			if (!hasExport) {
				t.skip('elementHasStyleRule is not exported by this revision');
				return;
			}

			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { elementHasStyleRule } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);

				createDynamicStyleSheet([
					'.hash-simple { background-color: rgb(11, 22, 33); }',
					'.t-parent > .t-child { background: linear-gradient(90deg, var(--TestAccent), transparent); }',
				]);

				const parent = document.createElement('div');
				parent.className = 't-parent';

				const simple = document.createElement('div');
				simple.className = 'hash-simple';
				simple.style.backgroundColor = 'rgb(255, 255, 255)';

				const child = document.createElement('div');
				child.className = 't-child';
				parent.appendChild(child);
				document.body.append(parent, simple);

				return {
					simpleLike: elementHasStyleRule(simple, { value: '11, 22, 33', match: 'like' }),
					simpleExactHit: elementHasStyleRule(simple, { value: 'rgb(11, 22, 33)', match: 'exact' }),
					simpleExactMiss: elementHasStyleRule(simple, { value: '11, 22, 33', match: 'exact' }),
					compoundInsensitiveHit: elementHasStyleRule(child, {
						value: '--testaccent',
						caseInsensitive: true,
					}),
					compoundSensitiveMiss: elementHasStyleRule(child, {
						value: '--testaccent',
						caseInsensitive: false,
					}),
					unmatchedElement: elementHasStyleRule(parent, { value: '11, 22, 33' }),
				};
			}, modUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res, {
				simpleLike: true,
				simpleExactHit: true,
				simpleExactMiss: false,
				compoundInsensitiveHit: true,
				compoundSensitiveMiss: false,
				unmatchedElement: false,
			});
		});
	});

	it('finds unique scoped elements once via findElementsByStyleRule', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { findElementsByStyleRule } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);

				createDynamicStyleSheet([
					'.t-match-a { background: rgb(70, 80, 90); }',
					'.t-match-b { background: rgb(70, 80, 90); }',
				]);

				const scopedOne = document.createElement('div');
				scopedOne.className = 't-scope-item t-match-a t-match-b';
				scopedOne.dataset.id = 'scoped-1';

				const outOfScope = document.createElement('div');
				outOfScope.className = 't-outside t-match-a';
				outOfScope.dataset.id = 'outside';

				document.body.append(scopedOne, outOfScope);

				const foundIds = [];
				findElementsByStyleRule({
					scope: '.t-scope-item',
					properties: ['background'],
					value: 'rgb(70, 80, 90)',
					callback: el => foundIds.push(el.dataset.id),
				});

				const emptyIds = [];
				findElementsByStyleRule({
					scope: '.t-nonexistent',
					value: 'rgb(70, 80, 90)',
					callback: el => emptyIds.push(el.dataset.id),
				});

				return { foundIds, emptyIds };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res.foundIds, ['scoped-1']);
			assert.deepEqual(res.emptyIds, []);
		});
	});

	it('enforces match: "exact" vs "like" in findElementsByStyleRule (kills M8)', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { findElementsByStyleRule } = await import(mUrl);
				const { createDynamicStyleSheet } = await import(dUrl);

				createDynamicStyleSheet([
					'.t-exact-bg { background-color: rgb(70, 80, 90); }',
				]);

				const el = document.createElement('div');
				el.className = 't-scope-exact t-exact-bg';
				el.dataset.id = 'exact-1';
				document.body.appendChild(el);

				const exactHit = [];
				findElementsByStyleRule({
					scope: '.t-scope-exact',
					properties: ['background-color'],
					match: 'exact',
					value: 'rgb(70, 80, 90)',
					callback: node => exactHit.push(node.dataset.id),
				});

				const exactPartialMiss = [];
				findElementsByStyleRule({
					scope: '.t-scope-exact',
					properties: ['background-color'],
					match: 'exact',
					value: '70, 80, 90',
					callback: node => exactPartialMiss.push(node.dataset.id),
				});

				const likePartialHit = [];
				findElementsByStyleRule({
					scope: '.t-scope-exact',
					properties: ['background-color'],
					match: 'like',
					value: '70, 80, 90',
					callback: node => likePartialHit.push(node.dataset.id),
				});

				return { exactHit, exactPartialMiss, likePartialHit };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res.exactHit, ['exact-1']);
			assert.deepEqual(res.exactPartialMiss, []);
			assert.deepEqual(res.likePartialHit, ['exact-1']);
		});
	});
});
