/**
 * Pre-document instrumentation injected only when `probe: true` (contract tests and
 * benchmark structural probes). Never injected during timed benchmark iterations.
 */
export const PROBE_BOOTSTRAP_SOURCE = `(() => {
	if (window.__probe) return;

	const NativeMutationObserver = window.MutationObserver;
	const nativeRequestAnimationFrame = window.requestAnimationFrame.bind(window);
	const nativeDocQuerySelectorAll = Document.prototype.querySelectorAll;
	const nativeElQuerySelectorAll = Element.prototype.querySelectorAll;

	const state = {
		observersCreated: 0,
		activeObservers: 0,
		peakActiveObservers: 0,
		observersDisconnected: 0,
		observeCalls: 0,
		observerDeliveries: 0,
		recordsDelivered: 0,
		rafScheduled: 0,
		rafExecuted: 0,
		querySelectorAllCalls: 0,
		observeConfigs: [],
	};

	class TrackedMutationObserver extends NativeMutationObserver {
		#isObserving = false;

		constructor(callback) {
			super((mutations, observer) => {
				state.observerDeliveries += 1;
				state.recordsDelivered += mutations.length;
				callback.call(this, mutations, observer);
			});
			state.observersCreated += 1;
		}

		observe(target, options) {
			if (!this.#isObserving) {
				this.#isObserving = true;
				state.activeObservers += 1;
				if (state.activeObservers > state.peakActiveObservers) {
					state.peakActiveObservers = state.activeObservers;
				}
			}
			state.observeCalls += 1;
			state.observeConfigs.push({
				childList: Boolean(options?.childList),
				attributes: Boolean(options?.attributes),
				subtree: Boolean(options?.subtree),
				attributeFilter: Array.isArray(options?.attributeFilter)
					? [...options.attributeFilter]
					: null,
			});
			return super.observe(target, options);
		}

		disconnect() {
			if (this.#isObserving) {
				this.#isObserving = false;
				state.activeObservers = Math.max(0, state.activeObservers - 1);
				state.observersDisconnected += 1;
			}
			return super.disconnect();
		}
	}

	window.MutationObserver = TrackedMutationObserver;

	window.requestAnimationFrame = function trackedRequestAnimationFrame(callback) {
		state.rafScheduled += 1;
		return nativeRequestAnimationFrame(timestamp => {
			state.rafExecuted += 1;
			callback(timestamp);
		});
	};

	Document.prototype.querySelectorAll = function trackedDocQuerySelectorAll(selector) {
		state.querySelectorAllCalls += 1;
		return nativeDocQuerySelectorAll.call(this, selector);
	};

	Element.prototype.querySelectorAll = function trackedElQuerySelectorAll(selector) {
		state.querySelectorAllCalls += 1;
		return nativeElQuerySelectorAll.call(this, selector);
	};

	window.__probe = {
		reset() {
			state.observersCreated = 0;
			state.observersDisconnected = 0;
			state.observeCalls = 0;
			state.observerDeliveries = 0;
			state.recordsDelivered = 0;
			state.rafScheduled = 0;
			state.rafExecuted = 0;
			state.querySelectorAllCalls = 0;
			state.peakActiveObservers = state.activeObservers;
			state.observeConfigs = [];
		},
		snapshot() {
			return {
				observersCreated: state.observersCreated,
				activeObservers: state.activeObservers,
				peakActiveObservers: state.peakActiveObservers,
				observersDisconnected: state.observersDisconnected,
				observeCalls: state.observeCalls,
				observerDeliveries: state.observerDeliveries,
				recordsDelivered: state.recordsDelivered,
				rafScheduled: state.rafScheduled,
				rafExecuted: state.rafExecuted,
				querySelectorAllCalls: state.querySelectorAllCalls,
				observeConfigs: state.observeConfigs.map(cfg => ({
					...cfg,
					attributeFilter: cfg.attributeFilter ? [...cfg.attributeFilter] : null,
				})),
			};
		},
	};
})();`;
