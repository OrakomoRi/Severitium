import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { setupSuite } from './helpers.js';

const MODULE_PATH = 'src/libs/modules/MutationHandler/MutationHandler.js';
const suite = setupSuite();

describe('MutationHandler — behavioral contracts', () => {
	it('dispatches childList mutations via shared onMutation handlers', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { onMutation } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				let additionsA = 0;
				let additionsB = 0;
				onMutation(records => {
					for (const rec of records) additionsA += rec.addedNodes.length;
				});
				onMutation(records => {
					for (const rec of records) additionsB += rec.addedNodes.length;
				});

				const box = document.createElement('div');
				const child = document.createElement('span');
				box.appendChild(child);
				document.body.appendChild(box);
				await flushMutationFrame();

				return { additionsA, additionsB };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.ok(res.additionsA >= 1);
			assert.equal(res.additionsA, res.additionsB);
		});
	});

	it('fires immediately for pre-existing matching elements and dynamically added subtrees', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				const pre = document.createElement('div');
				pre.className = 't-item';
				pre.dataset.id = 'pre';
				document.body.appendChild(pre);

				const seenIds = [];
				watchElement('.t-item', el => {
					seenIds.push(el.dataset.id);
				});

				const wrapper = document.createElement('section');
				const nested = document.createElement('div');
				nested.className = 't-item';
				nested.dataset.id = 'nested';
				wrapper.appendChild(nested);

				const direct = document.createElement('div');
				direct.className = 't-item';
				direct.dataset.id = 'direct';

				document.body.appendChild(wrapper);
				document.body.appendChild(direct);
				await flushMutationFrame();

				return seenIds;
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res.sort(), ['direct', 'nested', 'pre']);
		});
	});

	it('triggers callbacks for both parent and child when a selector matches nested elements', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				const seen = [];
				watchElement('.t-dot, .t-dot > div', el => {
					seen.push(el.dataset.role);
				});

				const outer = document.createElement('div');
				outer.className = 't-dot';
				outer.dataset.role = 'outer';

				const inner = document.createElement('div');
				inner.dataset.role = 'inner';
				outer.appendChild(inner);

				document.body.appendChild(outer);
				await flushMutationFrame();

				return seen;
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res.sort(), ['inner', 'outer']);
		});
	});

	it('coalesces multiple class changes within one frame and ignores unrelated attributes', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame, settleFrames } = await import(dUrl);

				let calls = 0;
				let lastActive = null;
				watchElement('.t-card', el => {
					calls += 1;
					lastActive = el.classList.contains('is-active');
				});

				const card = document.createElement('div');
				card.className = 't-card';
				document.body.appendChild(card);
				await flushMutationFrame();
				const afterAppear = calls;

				for (let i = 0; i < 10; i += 1) {
					card.classList.toggle('is-active', i % 2 === 1);
				}
				await flushMutationFrame();
				const afterClassBurst = calls;

				card.setAttribute('data-other', 'ignored');
				await settleFrames(2);
				const afterUnrelatedAttr = calls;

				return { afterAppear, afterClassBurst, afterUnrelatedAttr, lastActive };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.afterAppear, 1);
			assert.equal(res.afterClassBurst, 2);
			assert.equal(res.afterUnrelatedAttr, 2);
			assert.equal(res.lastActive, true);
		});
	});

	it('supports appearance-only watchers (attributeFilter: []) without self-retriggering', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame, settleFrames } = await import(dUrl);

				let calls = 0;
				watchElement('.t-modal-row', el => {
					calls += 1;
					el.classList.add('is-decorated');
					el.dataset.state = 'ready';
				}, { attributeFilter: [] });

				const row = document.createElement('div');
				row.className = 't-modal-row';
				document.body.appendChild(row);
				await flushMutationFrame();

				row.classList.add('extra-class');
				row.setAttribute('style', 'color: red');
				await settleFrames(2);

				return {
					calls,
					decorated: row.classList.contains('is-decorated'),
					state: row.dataset.state,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.calls, 1);
			assert.equal(res.decorated, true);
			assert.equal(res.state, 'ready');
		});
	});

	it('tracks non-class attributes, coalesces changes, and stops firing after removal', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame, settleFrames } = await import(dUrl);

				let calls = 0;
				watchElement('.t-qty', () => {
					calls += 1;
				}, { attributeFilter: ['style'] });

				const qty = document.createElement('span');
				qty.className = 't-qty';
				document.body.appendChild(qty);
				await flushMutationFrame();
				const afterAppear = calls;

				qty.style.color = 'red';
				qty.style.marginTop = '8px';
				await flushMutationFrame();
				const afterStyleBurst = calls;

				qty.classList.add('unrelated-class');
				await settleFrames(2);
				const afterClassChange = calls;

				qty.remove();
				await flushMutationFrame();
				qty.style.color = 'blue';
				await settleFrames(2);
				const afterRemoval = calls;

				return { afterAppear, afterStyleBurst, afterClassChange, afterRemoval };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.afterAppear, 1);
			assert.equal(res.afterStyleBurst, 2);
			assert.equal(res.afterClassChange, 2);
			assert.equal(res.afterRemoval, 2);
		});
	});

	it('supports multiple independent class watchers on the same element and child class reuse', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				let cardHitsA = 0;
				let cardHitsB = 0;
				let badgeHits = 0;
				let lastRarity = '';

				watchElement('.t-card', () => {
					cardHitsA += 1;
				});
				watchElement('.t-card', () => {
					cardHitsB += 1;
				});
				watchElement('.t-card > .t-badge', el => {
					badgeHits += 1;
					const rarity = [...el.classList].find(c => c.startsWith('rarity-')) || 'none';
					el.closest('.t-card').dataset.rarity = rarity;
					lastRarity = rarity;
				});

				const card = document.createElement('div');
				card.className = 't-card';
				const badge = document.createElement('span');
				badge.className = 't-badge rarity-common';
				card.appendChild(badge);
				document.body.appendChild(card);
				await flushMutationFrame();

				badge.className = 't-badge rarity-legendary';
				await flushMutationFrame();

				return {
					cardHitsA,
					cardHitsB,
					badgeHits,
					lastRarity,
					cardRarity: card.dataset.rarity,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.cardHitsA, 1);
			assert.equal(res.cardHitsB, 1);
			assert.equal(res.badgeHits, 2);
			assert.equal(res.lastRarity, 'rarity-legendary');
			assert.equal(res.cardRarity, 'rarity-legendary');
		});
	});
});

describe('MutationHandler — failure isolation', () => {
	it('keeps dispatching the batch when an onMutation handler or a watch callback throws', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const reported = [];
				const origConsoleError = console.error;
				console.error = (...args) => {
					const err = args.find(a => a instanceof Error);
					if (err) reported.push(err.message);
				};

				const { onMutation, watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				let laterHandlerRuns = 0;
				onMutation(() => {
					throw new Error('handler failure');
				});
				onMutation(() => {
					laterHandlerRuns += 1;
				});

				let flakyCalls = 0;
				watchElement('.t-flaky', () => {
					flakyCalls += 1;
					if (flakyCalls === 1) throw new Error('callback failure');
				});
				let steadyCalls = 0;
				watchElement('.t-flaky', () => {
					steadyCalls += 1;
				});

				const el = document.createElement('div');
				el.className = 't-flaky';
				document.body.appendChild(el);
				await flushMutationFrame();
				const afterAppear = { flakyCalls, steadyCalls };

				el.classList.add('changed');
				await flushMutationFrame();
				console.error = origConsoleError;

				return { laterHandlerRuns, afterAppear, flakyCalls, steadyCalls, reported };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.ok(res.laterHandlerRuns >= 1);
			assert.deepEqual(res.afterAppear, { flakyCalls: 1, steadyCalls: 1 });
			// The element stayed registered despite the first failure, so its class change reached it again
			assert.equal(res.flakyCalls, 2);
			assert.equal(res.steadyCalls, 2);
			assert.ok(res.reported.includes('handler failure'));
			assert.ok(res.reported.includes('callback failure'));
		});
	});
});

describe('MutationHandler — resource & optimization invariants', () => {
	it('uses O(1) MutationObservers across 500 elements with multiple class watchers', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { createCardGrid, flushMutationFrame } = await import(dUrl);

				window.__probe.reset();
				for (let w = 0; w < 5; w += 1) {
					watchElement(`.t-card[data-w="${w}"], .t-card`, el => {
						el.dataset.seen = '1';
					});
				}

				const grid = createCardGrid(500);
				document.body.appendChild(grid);
				await flushMutationFrame();

				const firstCard = grid.firstElementChild;
				firstCard.classList.add('is-selected');
				await flushMutationFrame();

				return {
					seenCards: grid.querySelectorAll('.t-card[data-seen="1"]').length,
					probe: window.__probe.snapshot(),
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.seenCards, 500);
			assert.ok(
				res.probe.observersCreated <= 3,
				`Expected O(1) observers for class watchers, got ${res.probe.observersCreated}`,
			);
			assert.ok(
				res.probe.peakActiveObservers <= 3,
				`Expected peak active observers <= 3, got ${res.probe.peakActiveObservers}`,
			);
		});
	});

	it('uses O(1) MutationObservers for appearance-only watchers across 500 elements', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { createCardGrid, flushMutationFrame } = await import(dUrl);

				window.__probe.reset();
				watchElement('.t-card', el => {
					el.dataset.appeared = '1';
				}, { attributeFilter: [] });

				const grid = createCardGrid(500);
				document.body.appendChild(grid);
				await flushMutationFrame();

				return {
					appeared: grid.querySelectorAll('.t-card[data-appeared="1"]').length,
					probe: window.__probe.snapshot(),
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.appeared, 500);
			assert.ok(
				res.probe.observersCreated <= 2,
				`Expected <= 2 observers for appearance-only watcher, got ${res.probe.observersCreated}`,
			);
		});
	});

	it('disconnects per-element non-class attribute observers on removal', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { createCardGrid, flushMutationFrame } = await import(dUrl);

				watchElement('.t-qty', el => {
					el.dataset.cleaned = '1';
				}, { attributeFilter: ['style'] });

				const baselineActive = window.__probe.snapshot().activeObservers;
				window.__probe.reset();

				const grid = createCardGrid(50);
				document.body.appendChild(grid);
				await flushMutationFrame();
				const whileMounted = window.__probe.snapshot();

				grid.remove();
				await flushMutationFrame();
				const afterUnmount = window.__probe.snapshot();

				return { baselineActive, whileMounted, afterUnmount };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.ok(res.whileMounted.activeObservers >= res.baselineActive + 50);
			assert.ok(res.afterUnmount.observersDisconnected >= 50);
			assert.equal(res.afterUnmount.activeObservers, res.baselineActive);
		});
	});

	it('releases attribute observers by registration, even when the element no longer matches its selector', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { createCardGrid, flushMutationFrame } = await import(dUrl);

				let calls = 0;
				// Ancestor-dependent selector: a removed card alone no longer matches it
				watchElement('.t-list .t-card .t-qty', () => {
					calls += 1;
				}, { attributeFilter: ['style'] });

				const baselineActive = window.__probe.snapshot().activeObservers;
				const grid = createCardGrid(20);
				document.body.appendChild(grid);
				await flushMutationFrame();
				const whileMounted = window.__probe.snapshot().activeObservers - baselineActive;

				// Re-class one qty before its removal, remove single cards, and move one card within the grid
				const cards = [...grid.children];
				cards[0].querySelector('.t-qty').className = 't-renamed';
				for (const card of cards.slice(0, 10)) card.remove();
				grid.appendChild(cards[10]);
				await flushMutationFrame();
				const afterPartial = window.__probe.snapshot().activeObservers - baselineActive;

				// The moved card is still observed
				const callsBefore = calls;
				cards[10].querySelector('.t-qty').style.color = 'blue';
				await flushMutationFrame();
				const movedStillObserved = calls === callsBefore + 1;

				grid.remove();
				await flushMutationFrame();

				return {
					whileMounted,
					afterPartial,
					movedStillObserved,
					afterAll: window.__probe.snapshot().activeObservers - baselineActive,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.whileMounted, 20);
			assert.equal(res.afterPartial, 10);
			assert.equal(res.movedStillObserved, true);
			assert.equal(res.afterAll, 0);
		});
	});

	it('allows detached watched DOM elements to be garbage-collected', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { createCardGrid, flushMutationFrame } = await import(dUrl);

				watchElement('.t-card', el => {
					el.dataset.watched = '1';
				});
				watchElement('.t-badge', el => {
					el.dataset.badge = '1';
				}, { attributeFilter: [] });

				const grid = createCardGrid(200);
				document.body.appendChild(grid);
				await flushMutationFrame();

				window.__weakRefs = [...grid.querySelectorAll('.t-card, .t-badge')].map(el => new WeakRef(el));
				grid.remove();
				await flushMutationFrame();
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			await sandbox.collectGarbage(3);

			const retainedCount = await sandbox.evaluate(() => {
				let alive = 0;
				for (const ref of window.__weakRefs) {
					if (ref.deref() !== undefined) alive += 1;
				}
				return alive;
			});

			assert.equal(retainedCount, 0, `Expected 0 retained detached elements, found ${retainedCount}`);
		});
	});

	it('runs onMutation handlers before watchElement on newly added nodes regardless of registration order', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { onMutation, watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				watchElement('.t-early', () => {});

				let observedColorInOnMutation = '';
				onMutation(mutations => {
					for (const { addedNodes } of mutations) {
						for (const node of addedNodes) {
							if (node.nodeType !== Node.ELEMENT_NODE) continue;
							if (node.matches('.t-ordered')) {
								observedColorInOnMutation = node.style.getPropertyValue('color');
							}
						}
					}
				});

				watchElement('.t-ordered', el => {
					el.style.removeProperty('color');
				}, { attributeFilter: ['style'] });

				const target = document.createElement('div');
				target.className = 't-ordered';
				target.style.color = 'rgb(12, 34, 56)';
				document.body.appendChild(target);
				await flushMutationFrame();

				return {
					observedColorInOnMutation,
					colorAfterWatch: target.style.getPropertyValue('color'),
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.observedColorInOnMutation, 'rgb(12, 34, 56)');
			assert.equal(res.colorAfterWatch, '');
		});
	});

	it('does not re-trigger per-element style observers on their own style cleanup', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { settleFrames } = await import(dUrl);

				let calls = 0;
				watchElement('.t-qty-self', el => {
					calls += 1;
					el.style.removeProperty('color');
				}, { attributeFilter: ['style'] });

				const el = document.createElement('span');
				el.className = 't-qty-self';
				el.style.color = 'red';
				document.body.appendChild(el);
				await settleFrames(2);
				const afterAppear = calls;

				el.style.color = 'blue';
				await settleFrames(2);
				const afterReapply = calls;

				return { afterAppear, afterReapply };
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.afterAppear, 1);
			assert.equal(res.afterReapply, 2);
		});
	});

	it('does not leak observers for elements added and removed synchronously in the same tick', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				watchElement('.t-transient', el => {
					el.dataset.seen = '1';
				}, { attributeFilter: ['style'] });

				const baselineActive = window.__probe.snapshot().activeObservers;

				const el = document.createElement('div');
				el.className = 't-transient';
				document.body.appendChild(el);
				el.remove();
				await flushMutationFrame();

				return {
					baselineActive,
					afterTransient: window.__probe.snapshot().activeObservers,
					seenAttr: el.dataset.seen || null,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.afterTransient, res.baselineActive);
			assert.equal(res.seenAttr, null);
		});
	});

	it('re-fires appearance callback when an element detached during its first callback is re-inserted (kills M3)', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				let calls = 0;
				watchElement('.t-detach-self', el => {
					calls += 1;
					if (calls === 1) el.remove();
				}, { attributeFilter: ['style'] });

				const baselineActive = window.__probe.snapshot().activeObservers;
				const el = document.createElement('div');
				el.className = 't-detach-self';
				document.body.appendChild(el);
				await flushMutationFrame();
				const afterDetachObservers = window.__probe.snapshot().activeObservers;

				document.body.appendChild(el);
				await flushMutationFrame();
				const afterReinsertCalls = calls;

				el.style.color = 'red';
				await flushMutationFrame();

				return {
					afterDetachObservers,
					baselineActive,
					afterReinsertCalls,
					afterStyleCalls: calls,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.afterDetachObservers, res.baselineActive);
			assert.equal(res.afterReinsertCalls, 2);
			assert.equal(res.afterStyleCalls, 3);
		});
	});

	it('defers observation cleanly when imported before document.body exists', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				document.body.remove();
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				const seen = [];
				watchElement('.t-before-body', el => seen.push(el.dataset.id));

				const body = document.createElement('body');
				const item = document.createElement('div');
				item.className = 't-before-body';
				item.dataset.id = 'boot-1';
				body.appendChild(item);
				document.documentElement.appendChild(body);
				await flushMutationFrame();

				const later = document.createElement('div');
				later.className = 't-before-body';
				later.dataset.id = 'boot-2';
				document.body.appendChild(later);
				await flushMutationFrame();

				return seen;
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res.sort(), ['boot-1', 'boot-2']);
		});
	});

	it('defers observation cleanly when imported before document.documentElement exists', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				document.documentElement.remove();
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				const seen = [];
				watchElement('.t-before-html', el => seen.push(el.dataset.id));

				const html = document.createElement('html');
				document.appendChild(html);
				await Promise.resolve();

				const body = document.createElement('body');
				const item = document.createElement('div');
				item.className = 't-before-html';
				item.dataset.id = 'pre-html-1';
				body.appendChild(item);
				html.appendChild(body);
				await flushMutationFrame();

				return seen;
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.deepEqual(res, ['pre-html-1']);
		});
	});

	it('skips querySelectorAll on leaf additions and inactive removedNodes', async t => {
		const moduleUrl = suite.requireModule(t, MODULE_PATH);
		if (!moduleUrl) return;

		await suite.withSandbox(async sandbox => {
			const res = await sandbox.evaluate(async (mUrl, dUrl) => {
				const { watchElement } = await import(mUrl);
				const { flushMutationFrame } = await import(dUrl);

				for (let i = 0; i < 10; i += 1) {
					watchElement(`.t-inactive-${i}`, () => {});
				}
				watchElement('.t-inactive-style', () => {}, { attributeFilter: ['style'] });

				const root = document.createElement('div');
				document.body.appendChild(root);
				await flushMutationFrame();

				window.__probe.reset();
				const leaves = [];
				for (let i = 0; i < 50; i += 1) {
					const leaf = document.createElement('span');
					leaf.className = 't-leaf';
					root.appendChild(leaf);
					leaves.push(leaf);
				}
				await flushMutationFrame();

				for (const leaf of leaves) leaf.remove();
				await flushMutationFrame();

				return {
					querySelectorAllCalls: window.__probe.snapshot().querySelectorAllCalls,
				};
			}, moduleUrl, sandbox.runtimeUrl('dom.js'));

			assert.equal(res.querySelectorAllCalls, 0);
		});
	});
});
