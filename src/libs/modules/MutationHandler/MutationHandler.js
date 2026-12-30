const _mutationHandlers = [];
const _watchEntries = [];
const _extraAttrEntries = [];
const _classTargets = new WeakMap();
const _pendingClassTargets = new Set();
const _pendingMutations = [];

let _childListFlushScheduled = false;
let _classObserverStarted = false;
let _classFlushScheduled = false;
let _bodyReady = Boolean(document.body);

/** Call a subscriber; a throw is logged and does not cancel the rest of the batch. */
function _invoke(fn, arg) {
	try {
		fn(arg);
	} catch (e) {
		console.error('[Severitium]', e);
	}
}

/** Observe `document.body`, deferring cleanly if imported before `<body>` exists. */
function _observeBody(observer, options, onStarted) {
	if (document.body) {
		_bodyReady = true;
		observer.observe(document.body, options);
		if (onStarted) onStarted();
		return;
	}

	const waitRoot = document.documentElement || document;
	const wait = new MutationObserver(() => {
		if (!document.body) return;
		wait.disconnect();
		_bodyReady = true;
		observer.observe(document.body, options);
		if (onStarted) onStarted();
	});
	wait.observe(waitRoot, { childList: true, subtree: waitRoot === document });
}

const _childListObserver = new MutationObserver(mutations => {
	for (const rec of mutations) _pendingMutations.push(rec);
	if (_childListFlushScheduled) return;

	_childListFlushScheduled = true;
	requestAnimationFrame(() => {
		_childListFlushScheduled = false;
		const batch = _pendingMutations.splice(0);
		for (const handler of _mutationHandlers) _invoke(handler, batch);
		if (_watchEntries.length > 0) _dispatchWatchMutations(batch);
	});
});

_observeBody(_childListObserver, { childList: true, subtree: true }, () => {
	for (const entry of _watchEntries) {
		for (const el of document.querySelectorAll(entry.selector)) _attachEntry(entry, el);
	}
});

/** Start the shared subtree `class` observer on first use; it serves every element in `_classTargets`. */
function _ensureClassObserver() {
	if (_classObserverStarted) return;
	_classObserverStarted = true;

	const classObserver = new MutationObserver(mutations => {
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
				if (!target.isConnected) continue;
				const callbacks = _classTargets.get(target);
				if (!callbacks) continue;
				for (const cb of callbacks) _invoke(cb, target);
			}
		});
	});

	_observeBody(classObserver, { attributes: true, subtree: true, attributeFilter: ['class'] });
}

/** Pass `node` and each of its descendants that match the entry's selector to `handler`. */
function _collectTargets(node, entry, handler) {
	if (node.matches(entry.selector)) handler(entry, node);
	if (node.childElementCount > 0) {
		for (const el of node.querySelectorAll(entry.selector)) handler(entry, el);
	}
}

/**
 * Register an element with a watcher once: run the appearance callback, then subscribe it to class
 * changes and, for non-class attributes, give it its own observer. A throwing callback still leaves
 * the element registered, so its next change gets another try.
 */
function _attachEntry(entry, el) {
	if (entry.seen.has(el)) return;
	entry.seen.add(el);

	_invoke(entry.callback, el);
	if (!el.isConnected) {
		entry.seen.delete(el);
		return;
	}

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
				if (!el.isConnected || !entry.extraObservers.has(el)) return;
				_invoke(entry.callback, el);
				// Drop only the records the callback itself produced (e.g. removing a style property)
				obs.takeRecords();
			});
		});
		entry.extraObservers.set(el, obs);
		obs.observe(el, { attributes: true, attributeFilter: entry.extraAttrs });
	}
}

/**
 * Register added elements with every watcher, then release the attribute observers of elements
 * that left the document.
 *
 * Release goes by registration, not by selector: an element is released even when its classes or
 * ancestors changed before removal, and an element moved within the batch stays connected and kept.
 * Removals are looked at only while an attribute observer exists, and only up to the first one found:
 * `removedNodes.length` is a DOM binding call, too costly to make for every record of every batch.
 */
function _dispatchWatchMutations(mutations) {
	let checkRemovals = false;
	for (const entry of _extraAttrEntries) {
		if (entry.extraObservers.size > 0) {
			checkRemovals = true;
			break;
		}
	}
	let hasRemovals = false;

	for (const rec of mutations) {
		if (checkRemovals && !hasRemovals && rec.removedNodes.length > 0) hasRemovals = true;
		for (const node of rec.addedNodes) {
			if (node.nodeType !== Node.ELEMENT_NODE || !node.isConnected) continue;
			for (const entry of _watchEntries) {
				_collectTargets(node, entry, _attachEntry);
			}
		}
	}

	if (!hasRemovals) return;

	for (const entry of _extraAttrEntries) {
		for (const [el, obs] of entry.extraObservers) {
			if (el.isConnected) continue;
			obs.disconnect();
			entry.extraObservers.delete(el);
			entry.seen.delete(el);
		}
	}
}

/**
 * Register a handler for every `childList` mutation in the document.
 *
 * All handlers share one MutationObserver and receive the records batched once per animation frame,
 * before any `watchElement` callback for the same newly added nodes. A throwing handler is logged
 * via `console.error` and does not stop the others.
 *
 * @param {(mutations: MutationRecord[]) => void} fn
 */
export function onMutation(fn) {
	_mutationHandlers.push(fn);
}

/**
 * Call `callback` for every element matching `selector`: once when it appears (or at once, if it is
 * already in the DOM) and again whenever one of its watched attributes changes, at most once per frame.
 *
 * Cost: appearance-only and class-only watchers create no per-element observers; additions share one
 * `childList` observer and class changes one subtree `class` observer. Only non-class attributes get a
 * per-element observer, released once the element leaves the document.
 *
 * Contract:
 * - The selector is tested only when an element is inserted. An element that starts to match later
 *   through a class or ancestor change is not picked up, and a registered element keeps receiving
 *   callbacks after it stops matching: callbacks recompute state from the element itself.
 * - The appearance callback fires once per element instance; a non-class watcher fires it again when
 *   the same instance is re-inserted after its removal.
 * - A throwing callback is logged via `console.error` and does not stop the others.
 *
 * @param {string} selector
 * @param {(element: HTMLElement) => void} callback
 * @param {object} [options]
 * @param {string[]} [options.attributeFilter=['class']] - Attributes whose changes re-run the callback;
 *   `[]` for appearance only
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

	if (_bodyReady && document.body) {
		for (const el of document.querySelectorAll(selector)) _attachEntry(entry, el);
	}
}
