const _mutationHandlers = [];
const _watchEntries = [];
const _extraAttrEntries = [];
const _classTargets = new WeakMap();
const _pendingClassTargets = new Set();

let _childListDispatcherRegistered = false;
let _classObserverStarted = false;
let _classFlushScheduled = false;

new MutationObserver(mutations => {
	requestAnimationFrame(() => {
		for (const handler of _mutationHandlers) handler(mutations);
	});
}).observe(document.body, { childList: true, subtree: true });

function _ensureClassObserver() {
	if (_classObserverStarted) return;
	_classObserverStarted = true;

	new MutationObserver(mutations => {
		for (const { target } of mutations) {
			if (_classTargets.has(target)) _pendingClassTargets.add(target);
		}
		if (_pendingClassTargets.size === 0 || _classFlushScheduled) return;

		_classFlushScheduled = true;
		requestAnimationFrame(() => {
			_classFlushScheduled = false;
			const batch = [..._pendingClassTargets];
			_pendingClassTargets.clear();
			for (const target of batch) {
				const callbacks = _classTargets.get(target);
				if (!callbacks) continue;
				for (const cb of callbacks) cb(target);
			}
		});
	}).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
}

function _collectTargets(node, selector, callback) {
	if (node.matches(selector)) callback(node);
	for (const el of node.querySelectorAll(selector)) callback(el);
}

function _attachEntry(entry, el) {
	if (entry.seen.has(el)) return;
	entry.seen.add(el);

	if (entry.watchClass) {
		let callbacks = _classTargets.get(el);
		if (!callbacks) {
			callbacks = new Set();
			_classTargets.set(el, callbacks);
		}
		callbacks.add(entry.callback);
	}

	if (entry.extraObservers) {
		let flushScheduled = false;
		const obs = new MutationObserver(() => {
			if (flushScheduled) return;
			flushScheduled = true;
			requestAnimationFrame(() => {
				flushScheduled = false;
				entry.callback(el);
			});
		});
		entry.extraObservers.set(el, obs);
		obs.observe(el, { attributes: true, attributeFilter: entry.extraAttrs });
	}

	entry.callback(el);
}

function _detachEntry(entry, el) {
	const obs = entry.extraObservers?.get(el);
	if (!obs) return;
	obs.disconnect();
	entry.extraObservers.delete(el);
	entry.seen.delete(el);
}

function _ensureChildListDispatcher() {
	if (_childListDispatcherRegistered) return;
	_childListDispatcherRegistered = true;

	onMutation(mutations => {
		for (const { addedNodes, removedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				for (const entry of _watchEntries) {
					_collectTargets(node, entry.selector, el => _attachEntry(entry, el));
				}
			}

			if (_extraAttrEntries.length === 0) continue;
			for (const node of removedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				for (const entry of _extraAttrEntries) {
					_collectTargets(node, entry.selector, el => _detachEntry(entry, el));
				}
			}
		}
	});
}

/**
 * Register a handler that is called on every DOM mutation (childList, subtree).
 * All handlers share a single MutationObserver and are batched via requestAnimationFrame.
 *
 * @param {function(MutationRecord[]): void} fn - The handler to register
 */
export function onMutation(fn) {
	_mutationHandlers.push(fn);
}

/**
 * Watch for elements matching a selector: fires the callback when they first appear in the DOM
 * and whenever their observed attributes change thereafter.
 *
 * Class-only and appearance-only (`attributeFilter: []`) watchers create zero per-element
 * MutationObservers — DOM additions share one childList dispatcher, class changes share a
 * single subtree class observer backed by a WeakMap, and only non-class attributes allocate
 * dedicated per-element observers (cleaned up on removal).
 *
 * @param {string} selector - CSS selector for target elements
 * @param {function(HTMLElement): void} callback - Called on appearance and on each attribute change
 * @param {object} [options]
 * @param {string[]} [options.attributeFilter=['class']] - Attributes to watch for changes (`[]` for appearance only)
 */
export function watchElement(selector, callback, { attributeFilter = ['class'] } = {}) {
	const attrs = Array.isArray(attributeFilter) ? attributeFilter : [];
	const watchClass = attrs.includes('class');
	const extraAttrs = attrs.filter(attr => attr !== 'class');

	const entry = {
		selector,
		callback,
		watchClass,
		extraAttrs,
		seen: new WeakSet(),
		extraObservers: extraAttrs.length > 0 ? new Map() : null,
	};

	if (watchClass) _ensureClassObserver();
	_watchEntries.push(entry);
	if (entry.extraObservers) _extraAttrEntries.push(entry);
	_ensureChildListDispatcher();

	for (const el of document.querySelectorAll(selector)) _attachEntry(entry, el);
}