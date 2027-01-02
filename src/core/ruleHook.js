/**
 * Wrap `CSSStyleSheet.prototype.insertRule` and `deleteRule` once per caller.
 *
 * The original method runs first and unchanged: its return value and its exceptions reach the caller
 * as they are, and nothing the sink throws afterwards can reach the page's own code. The wrapped
 * methods are the ones installed at that moment, so earlier interceptors stay in the chain.
 *
 * @param {object} sink
 * @param {() => boolean} sink.active
 * @param {(rule: CSSStyleRule) => void} sink.inserted
 * @param {(rule: CSSStyleRule) => void} sink.deleted
 */
export function installRuleHook(sink) {
	const proto = CSSStyleSheet.prototype;
	const _insert = proto.insertRule;
	const _delete = proto.deleteRule;

	// `rule` only keeps the native `length` of 1; `arguments` passes the call through exactly as made
	proto.insertRule = function insertRule(rule) {
		const insertedIndex = _insert.apply(this, arguments);
		try {
			if (sink.active() && this.ownerNode?.dataset?.severitiumMirror !== '1') {
				const cssRule = this.cssRules[insertedIndex];
				if (cssRule?.selectorText && cssRule.style) sink.inserted(cssRule);
			}
		} catch (e) {
			console.error('[Severitium]', e);
		}
		return insertedIndex;
	};

	proto.deleteRule = function deleteRule(index) {
		let cssRule = null;
		try {
			if (sink.active()) {
				cssRule = this.cssRules[index] ?? null;
			}
		} catch (e) {
			console.error('[Severitium]', e);
		}
		const result = _delete.apply(this, arguments);
		if (cssRule?.selectorText) {
			try {
				sink.deleted(cssRule);
			} catch (e) {
				console.error('[Severitium]', e);
			}
		}
		return result;
	};
}
