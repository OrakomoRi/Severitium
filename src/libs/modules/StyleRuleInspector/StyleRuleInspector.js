/** `.a`: matches exactly the elements carrying class `a`, so `classList.contains()` answers it. */
const _simpleClassRe = /^\.([\w-]+)$/;

/**
 * Whether a stylesheet rule that matches `element` declares one of `properties` with the given value.
 *
 * Reads the declarations as written, bypassing the cascade and Severitium's own overrides. Each call
 * scans every rule in the document, testing the value before the selector; for states that change
 * often, `createRuleWatcher()` keeps an index instead.
 *
 * @param {HTMLElement} element
 * @param {object} options
 * @param {string[]} [options.properties=['background', 'background-color']] - Properties to inspect
 * @param {'like'|'exact'} [options.match='like'] - `like` looks for `value` as a substring, `exact` compares
 *   the whole declaration
 * @param {string} options.value - The value to look for
 * @param {boolean} [options.caseInsensitive=false]
 * @returns {boolean}
 */
export function elementHasStyleRule(element, {
	properties = ['background', 'background-color'],
	match = 'like',
	value = '',
	caseInsensitive = false
}) {
	const needle = caseInsensitive ? value.toLowerCase() : value;

	for (const sheet of document.styleSheets) {
		let rules;
		try {
			rules = sheet.cssRules;
		} catch (e) {
			continue; // cross-origin sheet
		}

		for (const rule of rules) {
			if (!rule.style || !rule.selectorText) continue;

			const valueMatches = properties.some(prop => {
				const raw = rule.style.getPropertyValue(prop).trim();
				const val = caseInsensitive ? raw.toLowerCase() : raw;
				return val && (match === 'exact' ? val === needle : val.includes(needle));
			});
			if (!valueMatches) continue;

			const simpleMatch = rule.selectorText.match(_simpleClassRe);
			if (simpleMatch) {
				if (element.classList.contains(simpleMatch[1])) return true;
			} else {
				try {
					if (element.matches(rule.selectorText)) return true;
				} catch (e) {
					// selector this browser cannot parse
				}
			}
		}
	}
	return false;
}

/**
 * Pass to `callback`, once each, the elements matching `scope` that a stylesheet rule declaring one of
 * `properties` with the given value applies to.
 *
 * Walks the rules rather than the elements, so the cost follows the number of rules. Reads the
 * declarations as written, bypassing the cascade.
 *
 * @param {object} options
 * @param {string} [options.scope='*'] - Selector limiting the elements considered
 * @param {string[]} [options.properties=['background']] - Properties to inspect
 * @param {'like'|'exact'} [options.match='like'] - `like` looks for `value` as a substring, `exact` compares
 *   the whole declaration
 * @param {string} options.value - The value to look for
 * @param {(element: HTMLElement) => void} options.callback
 */
export function findElementsByStyleRule({
	scope = '*',
	properties = ['background'],
	match = 'like',
	value = '',
	callback
}) {
	const targets = new Set(document.querySelectorAll(scope));
	if (targets.size === 0) return;

	const matched = new Set();

	for (const sheet of document.styleSheets) {
		let rules;
		try {
			rules = sheet.cssRules;
		} catch (e) {
			continue; // cross-origin sheet
		}

		for (const rule of rules) {
			if (!rule.selectorText || !rule.style) continue;

			const hasMatch = properties.some(prop => {
				const val = rule.style.getPropertyValue(prop).trim();
				return val && (match === 'exact' ? val === value : val.includes(value));
			});
			if (!hasMatch) continue;

			let elements;
			try {
				elements = document.querySelectorAll(rule.selectorText);
			} catch (e) {
				continue; // selector this browser cannot parse
			}

			for (const el of elements) {
				if (targets.has(el)) matched.add(el);
			}
		}
	}

	for (const el of matched) callback(el);
}
