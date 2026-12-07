/**
 * Wait for the current microtask checkpoint to drain.
 */
export function nextMicrotask() {
	return new Promise(resolve => queueMicrotask(resolve));
}

/**
 * Resolve strictly after the next animation frame commits and yields to the task queue.
 */
export function afterPaint() {
	return new Promise(resolve => {
		requestAnimationFrame(() => {
			const channel = new MessageChannel();
			channel.port1.onmessage = () => {
				channel.port1.close();
				channel.port2.close();
				resolve();
			};
			channel.port2.postMessage(null);
		});
	});
}

/**
 * Wait through MutationObserver microtasks and one subsequent animation-frame paint cycle.
 */
export async function flushMutationFrame() {
	await nextMicrotask();
	await afterPaint();
}

/**
 * Wait through multiple full paint frames (e.g. when chained rAF callbacks schedule work).
 *
 * @param {number} [count=2]
 */
export async function settleFrames(count = 2) {
	for (let i = 0; i < count; i += 1) {
		await afterPaint();
	}
}

/**
 * Build a generic nested card fixture with abstract semantic class names.
 *
 * @param {object} [options]
 * @param {number} [options.index=0]
 * @param {string} [options.cardClass='t-card']
 * @param {string} [options.badgeClass='t-badge is-common']
 * @param {string} [options.qtyStyle='color: rgb(255, 255, 255); margin-top: 4px; opacity: 0.9;']
 * @returns {HTMLDivElement}
 */
export function createCardNode({
	index = 0,
	cardClass = 't-card',
	badgeClass = 't-badge is-common',
	qtyStyle = 'color: rgb(255, 255, 255); margin-top: 4px; opacity: 0.9;',
} = {}) {
	const card = document.createElement('div');
	card.className = cardClass;
	card.dataset.index = String(index);

	const head = document.createElement('div');
	head.className = 't-head';

	const badge = document.createElement('span');
	badge.className = badgeClass;

	const qty = document.createElement('span');
	qty.className = 't-qty';
	if (qtyStyle) qty.setAttribute('style', qtyStyle);
	qty.textContent = String(index);

	const body = document.createElement('div');
	body.className = 't-body';

	const dot = document.createElement('div');
	dot.className = 't-dot';
	const dotInner = document.createElement('div');
	dotInner.className = 't-dot-inner';
	dot.appendChild(dotInner);

	head.appendChild(badge);
	head.appendChild(qty);
	card.appendChild(head);
	card.appendChild(body);
	card.appendChild(dot);

	return card;
}

/**
 * Build a grid container populated with `count` generic cards.
 *
 * @param {number} count
 * @param {object} [options]
 * @returns {HTMLDivElement}
 */
export function createCardGrid(count, options = {}) {
	const grid = document.createElement('div');
	grid.className = options.gridClass || 't-list';
	const frag = document.createDocumentFragment();
	for (let i = 0; i < count; i += 1) {
		frag.appendChild(createCardNode({ ...options, index: i }));
	}
	grid.appendChild(frag);
	return grid;
}

/**
 * Build a flat container of unrelated leaf elements used for background churn workloads.
 *
 * @param {number} count
 * @param {string} [itemClass='t-noise']
 * @returns {HTMLDivElement}
 */
export function createNoiseContainer(count, itemClass = 't-noise') {
	const root = document.createElement('div');
	root.className = 't-noise-root';
	const frag = document.createDocumentFragment();
	for (let i = 0; i < count; i += 1) {
		const el = document.createElement('span');
		el.className = itemClass;
		frag.appendChild(el);
	}
	root.appendChild(frag);
	return root;
}

/**
 * Create a `<style>` element in `document.head` and return helpers to insert CSS rules dynamically.
 *
 * @param {string[]} [initialRules=[]]
 */
export function createDynamicStyleSheet(initialRules = []) {
	const styleEl = document.createElement('style');
	if (initialRules.length > 0) {
		styleEl.textContent = initialRules.join('\n');
	}
	document.head.appendChild(styleEl);
	const sheet = styleEl.sheet;

	return {
		styleEl,
		sheet,
		insertRule(cssText) {
			return sheet.insertRule(cssText, sheet.cssRules.length);
		},
		remove() {
			styleEl.remove();
		},
	};
}
