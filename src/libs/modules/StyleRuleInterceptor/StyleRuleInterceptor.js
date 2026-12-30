/** `.a`, or `.a.a.a` doubled for specificity: either matches exactly the elements carrying class `a`. */
const _simpleClassRe = /^\.([\w-]+)(?:\.\1)*$/;
/** Interaction-only and pseudo-element rules: they never describe the state of the element itself. */
const _transientSelectorRe = /::|:(?:hover|active|focus|focus-visible|focus-within|before|after)\b/i;
let _proxyInstalled = false;
const _watchers = new Set();

/**
 * @typedef {object} RuleMatch
 * @property {string} value - The entry of `values` the rule carries
 * @property {string} selector - The rule's `selectorText`
 */

/**
 * @typedef {object} CacheEntry
 * @property {number} rank - Lowest index in `values` among active rules; lower wins
 * @property {Array<{ rank: number, rule: CSSStyleRule }>} entries - Active rules sorted by rank ascending
 */

/**
 * @typedef {object} RuleWatcher
 * @property {(element: HTMLElement) => string} resolveElement
 * @property {(callback: (match: RuleMatch) => void) => void} onInsert
 * @property {() => void} destroy
 */

/** Call `method` on every watcher; a throw is logged and reaches neither the other watchers nor the caller. */
function _forEachWatcher(method, ...args) {
	for (const watcher of _watchers) {
		try {
			watcher[method](...args);
		} catch (e) {
			console.error('[Severitium]', e);
		}
	}
}

/**
 * Wrap `CSSStyleSheet.prototype.insertRule` and `deleteRule` once, whatever the number of watchers.
 *
 * The original method runs first and unchanged: its return value and its exceptions reach the caller
 * as they are, and nothing a watcher throws afterwards can reach the page's own code. The wrapped
 * methods are the ones installed at that moment, so earlier interceptors stay in the chain.
 */
function _installProxy() {
	if (_proxyInstalled) return;
	_proxyInstalled = true;

	const proto = CSSStyleSheet.prototype;
	const _insert = proto.insertRule;
	const _delete = proto.deleteRule;

	// `rule` only keeps the native `length` of 1; `arguments` passes the call through exactly as made
	proto.insertRule = function insertRule(rule) {
		const insertedIndex = _insert.apply(this, arguments);
		if (_watchers.size > 0 && this.ownerNode?.dataset?.severitiumMirror !== '1') {
			try {
				const cssRule = this.cssRules[insertedIndex];
				if (cssRule?.selectorText && cssRule.style) _forEachWatcher('_process', cssRule);
			} catch (e) {
				console.error('[Severitium]', e);
			}
		}
		return insertedIndex;
	};

	proto.deleteRule = function deleteRule(index) {
		let cssRule = null;
		if (_watchers.size > 0) {
			try {
				cssRule = this.cssRules[index] ?? null;
			} catch (e) {
				console.error('[Severitium]', e);
			}
		}
		const result = _delete.apply(this, arguments);
		if (cssRule?.selectorText) _forEachWatcher('_evict', cssRule);
		return result;
	};
}

/**
 * Track which CSS selectors carry given property values, in rules already in the document and in
 * rules inserted or deleted afterwards.
 *
 * CSS rules and the elements they style may appear in either order: call `resolveElement()` when an
 * element appears, and use `onInsert()` (or `bindInsert()`) to re-tag elements whose CSS arrives later.
 *
 * Covered: top-level style rules from the initial scan, `insertRule` and `deleteRule`. Not covered:
 * rules nested in `@media`/`@supports`, `replace`/`replaceSync`, edits of a rule's declarations, and
 * stylesheets added or removed as a whole. Rules for `:hover`, `:active`, `:focus*` and pseudo-elements
 * are ignored: they describe a transient interaction or another box, not the element's state.
 *
 * @param {object} options
 * @param {string[]} options.values - Substrings to look for in property values (e.g. color fragments),
 *   in priority order: when an element matches several cached rules, the value listed first wins
 * @param {string[]} [options.properties=['background', 'background-color']] - Properties to inspect
 * @param {string|null} [options.scope=null] - Cache a rule only if an element currently in the DOM
 *   matches `selector` on or inside `scope` (`:is(scope):is(selector), :is(scope) :is(selector)`). A rule
 *   inserted before such an element exists is dropped for good and never reaches `onInsert`, so use
 *   it only when the scoped elements are guaranteed to render before their CSS.
 * @returns {RuleWatcher}
 */
export function createRuleWatcher({
	values,
	properties = ['background', 'background-color'],
	scope = null,
}) {
	/**
	 * Simple class rules by class name, resolved in O(classList.length).
	 * @type {Map<string, CacheEntry>}
	 */
	const classCache = new Map();
	/**
	 * Every other rule by selector, resolved through `element.matches()`.
	 * @type {Map<string, CacheEntry>}
	 */
	const complexCache = new Map();
	const insertListeners = [];

	/** Whether an element in the DOM matches `selector` on `scope` or inside `scope`. */
	function _matchesScope(selector) {
		try {
			return document.querySelector(`:is(${scope}):is(${selector}), :is(${scope}) :is(${selector})`) !== null;
		} catch (e) {
			return false;
		}
	}

	/** Index in `values` of the highest-priority value found in the inspected properties, or -1. */
	function _rankOf(style) {
		let best = -1;
		for (const prop of properties) {
			const raw = style.getPropertyValue(prop);
			if (!raw) continue;
			const limit = best === -1 ? values.length : best;
			for (let i = 0; i < limit; i += 1) {
				if (raw.includes(values[i])) {
					best = i;
					break;
				}
			}
			if (best === 0) break;
		}
		return best;
	}

	/** The cache a selector belongs to, and its key there. */
	function _cacheFor(selector) {
		const simpleMatch = selector.match(_simpleClassRe);
		return simpleMatch ? [classCache, simpleMatch[1]] : [complexCache, selector];
	}

	/** Cache the rule's value, retaining lower-priority fallbacks on eviction, and notify on priority gain. */
	function _process(rule) {
		const selector = rule.selectorText;
		if (_transientSelectorRe.test(selector)) return;

		const rank = _rankOf(rule.style);
		if (rank === -1) return;

		const [cache, key] = _cacheFor(selector);
		const known = cache.get(key);
		if (known && known.entries.some(item => item.rule === rule)) return;

		if (!known) {
			if (cache === complexCache) {
				// Validated once here, so resolveElement() and onInsert subscribers can call matches() unguarded
				try {
					document.documentElement.matches(selector);
				} catch (e) {
					return;
				}
			}
			if (scope && !_matchesScope(selector)) return;
		}

		const prevBestRank = known ? known.rank : Infinity;
		const entries = known ? known.entries : [];
		entries.push({ rank, rule });
		entries.sort((a, b) => a.rank - b.rank);
		cache.set(key, { rank: entries[0].rank, entries });

		if (rank >= prevBestRank) return;

		const match = { value: values[rank], selector };
		for (const cb of insertListeners) {
			try {
				cb(match);
			} catch (e) {
				console.error('[Severitium]', e);
			}
		}
	}

	/** Drop the deleted rule and fall back to the next-best active rule for the same selector if any. */
	function _evict(rule) {
		const [cache, key] = _cacheFor(rule.selectorText);
		const known = cache.get(key);
		if (!known) return;
		const idx = known.entries.findIndex(item => item.rule === rule);
		if (idx === -1) return;
		known.entries.splice(idx, 1);
		if (known.entries.length === 0) {
			cache.delete(key);
		} else {
			known.rank = known.entries[0].rank;
		}
	}

	const entry = { _process, _evict };
	_watchers.add(entry);
	_installProxy();

	// Rules inserted before this watcher existed
	for (const sheet of document.styleSheets) {
		let rules;
		try {
			rules = sheet.cssRules;
		} catch (e) {
			continue; // cross-origin sheet
		}
		for (const rule of rules) {
			if (rule.selectorText && rule.style) _process(rule);
		}
	}

	return {
		/**
		 * The highest-priority value among the cached rules that match the element.
		 *
		 * @param {HTMLElement} element
		 * @returns {string} The matching entry of `values`, or `''` when no cached rule matches
		 */
		resolveElement(element) {
			let best = values.length;

			if (classCache.size > 0) {
				for (const cls of element.classList) {
					const hit = classCache.get(cls);
					if (hit && hit.rank < best) best = hit.rank;
				}
			}

			if (best > 0) {
				for (const [selector, hit] of complexCache) {
					if (hit.rank < best && element.matches(selector)) {
						best = hit.rank;
						if (best === 0) break;
					}
				}
			}

			return best < values.length ? values[best] : '';
		},

		/**
		 * Subscribe to new selector–value associations: called when a rule brings a watched value for a
		 * selector that had none cached yet, or only a lower-priority one.
		 *
		 * @param {(match: RuleMatch) => void} callback
		 */
		onInsert(callback) {
			insertListeners.push(callback);
		},

		/**
		 * Stop receiving rules. Values cached so far stay resolvable; the `insertRule`/`deleteRule`
		 * wrappers stay installed for the other watchers.
		 */
		destroy() {
			_watchers.delete(entry);
		},
	};
}

/**
 * Re-tag elements already in the DOM when their CSS arrives after them: on each new association, run
 * `handler` for every element matching `targetSelector` that the rule's selector matches.
 *
 * @param {RuleWatcher} watcher
 * @param {string} targetSelector - The elements `handler` tags; a constant, valid selector
 * @param {(element: HTMLElement) => void} handler - Recomputes the element's state from scratch
 */
export function bindInsert(watcher, targetSelector, handler) {
	watcher.onInsert(({ selector }) => {
		for (const el of document.querySelectorAll(targetSelector)) {
			if (el.matches(selector)) handler(el);
		}
	});
}
