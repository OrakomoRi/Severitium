import { installRuleHook } from './ruleHook.js';

function wrapBundleSource(source, runId) {
	return `(function(__svScope){"use strict";__svScope.started=true;const{setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame,cancelAnimationFrame,queueMicrotask,MutationObserver,ResizeObserver}=__svScope.globals;try{\n${source}\n__svScope.completed=true;}catch(e){__svScope.error=e;}})(document.currentScript.__svScope);\n//# sourceURL=severitium-modules-${runId}.js`;
}

function createScope(carried, setRuleSink) {
	const controller = new AbortController();
	const timeouts = new Set();
	const intervals = new Set();
	const rafs = new Set();
	const observers = new Set();
	const disposers = [];
	let active = true;

	const nativeSetTimeout = globalThis.setTimeout.bind(globalThis);
	const nativeClearTimeout = globalThis.clearTimeout.bind(globalThis);
	const nativeSetInterval = globalThis.setInterval.bind(globalThis);
	const nativeClearInterval = globalThis.clearInterval.bind(globalThis);
	const nativeRaf = globalThis.requestAnimationFrame.bind(globalThis);
	const nativeCancelRaf = globalThis.cancelAnimationFrame.bind(globalThis);
	const nativeQueueMicrotask = globalThis.queueMicrotask.bind(globalThis);
	const NativeMutationObserver = globalThis.MutationObserver;
	const NativeResizeObserver = globalThis.ResizeObserver;

	class TrackedMutationObserver {
		constructor(callback) {
			this._inner = new NativeMutationObserver((records) => {
				if (!active) return;
				callback.call(this, records, this);
			});
			observers.add(this._inner);
		}
		observe(target, options) {
			if (!active) return;
			observers.add(this._inner);
			return this._inner.observe(target, options);
		}
		disconnect() {
			observers.delete(this._inner);
			return this._inner.disconnect();
		}
		takeRecords() {
			return this._inner.takeRecords();
		}
	}

	class TrackedResizeObserver {
		constructor(callback) {
			this._inner = new NativeResizeObserver((entries) => {
				if (!active) return;
				callback.call(this, entries, this);
			});
			observers.add(this._inner);
		}
		observe(target, options) {
			if (!active) return;
			observers.add(this._inner);
			return this._inner.observe(target, options);
		}
		unobserve(target) {
			return this._inner.unobserve(target);
		}
		disconnect() {
			observers.delete(this._inner);
			return this._inner.disconnect();
		}
	}

	const globals = {
		setTimeout(fn, delay, ...args) {
			if (!active) return 0;
			let id = 0;
			id = nativeSetTimeout(() => {
				timeouts.delete(id);
				if (!active) return;
				if (typeof fn === 'function') fn(...args);
			}, delay);
			timeouts.add(id);
			return id;
		},
		clearTimeout(id) {
			timeouts.delete(id);
			return nativeClearTimeout(id);
		},
		setInterval(fn, delay, ...args) {
			if (!active) return 0;
			const id = nativeSetInterval(() => {
				if (!active) return;
				if (typeof fn === 'function') fn(...args);
			}, delay);
			intervals.add(id);
			return id;
		},
		clearInterval(id) {
			intervals.delete(id);
			return nativeClearInterval(id);
		},
		requestAnimationFrame(fn) {
			if (!active) return 0;
			let id = 0;
			id = nativeRaf((ts) => {
				rafs.delete(id);
				if (!active) return;
				fn(ts);
			});
			rafs.add(id);
			return id;
		},
		cancelAnimationFrame(id) {
			rafs.delete(id);
			return nativeCancelRaf(id);
		},
		queueMicrotask(fn) {
			if (!active) return;
			nativeQueueMicrotask(() => {
				if (!active) return;
				fn();
			});
		},
		MutationObserver: TrackedMutationObserver,
		ResizeObserver: TrackedResizeObserver,
	};

	const scope = {
		signal: controller.signal,
		carried,
		globals,
		started: false,
		completed: false,
		error: null,
		onDispose(fn) {
			if (typeof fn === 'function') disposers.push(fn);
		},
		setRuleSink(sink) {
			if (active) setRuleSink(sink);
		},
		dispose() {
			if (!active) return [];
			active = false;
			setRuleSink(null);

			for (const obs of observers) {
				try { obs.disconnect(); } catch {}
			}
			observers.clear();

			for (const id of timeouts) nativeClearTimeout(id);
			timeouts.clear();
			for (const id of intervals) nativeClearInterval(id);
			intervals.clear();
			for (const id of rafs) nativeCancelRaf(id);
			rafs.clear();

			controller.abort();

			const warnings = [];
			for (let i = disposers.length - 1; i >= 0; i -= 1) {
				try {
					disposers[i]();
				} catch (err) {
					warnings.push(err);
				}
			}
			disposers.length = 0;

			document.querySelectorAll('[data-sv-owned]').forEach((el) => {
				el.remove();
			});

			return warnings;
		},
	};

	return scope;
}

export class DevStatusBanner {
	constructor() {
		this._host = null;
		this._box = null;
		this._timer = 0;
		this._stickyText = null;
	}

	_ensure() {
		if (this._host && this._host.isConnected) return;
		const host = document.createElement('div');
		host.id = 'severitium-dev-status';
		host.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483646;pointer-events:none;';
		const shadow = host.attachShadow({ mode: 'open' });
		const style = document.createElement('style');
		style.textContent = [
			'.box{display:none;max-width:420px;padding:8px 12px;border-radius:6px;',
			'font:600 12px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;color:#f3f4f6;',
			'background:rgba(15,16,18,.92);border:1px solid rgba(255,255,255,.16);',
			'box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:pre-wrap;word-break:break-word;}',
			'.box.show{display:block;}',
			'.box.ok{border-color:rgba(118,255,51,.55);}',
			'.box.warn{border-color:rgba(255,193,7,.65);}',
			'.box.err{border-color:rgba(233,67,67,.75);}',
		].join('');
		const box = document.createElement('div');
		box.className = 'box';
		box.setAttribute('role', 'status');
		box.setAttribute('aria-live', 'polite');
		shadow.append(style, box);
		(document.body || document.documentElement).appendChild(host);
		this._host = host;
		this._box = box;
	}

	flash(text, tone = 'ok', durationMs = 2000) {
		this._ensure();
		clearTimeout(this._timer);
		this._box.className = `box show ${tone}`;
		this._box.textContent = text;
		this._timer = setTimeout(() => {
			if (this._stickyText) {
				this._box.className = `box show ${this._stickyText.tone}`;
				this._box.textContent = this._stickyText.text;
			} else {
				this._box.className = 'box';
			}
		}, durationMs);
	}

	sticky(text, tone = 'warn') {
		this._ensure();
		clearTimeout(this._timer);
		this._stickyText = { text, tone };
		this._box.className = `box show ${tone}`;
		this._box.textContent = text;
	}

	clearSticky() {
		this._stickyText = null;
		if (this._box) this._box.className = 'box';
	}
}

export class DevRuntime {
	constructor() {
		this._scope = null;
		this._good = null;
		this._run = 0;
		this._sink = null;
		this._carried = new Map();
		this._hookInstalled = false;
	}

	_ensureRuleHook() {
		if (this._hookInstalled) return;
		this._hookInstalled = true;
		installRuleHook({
			active: () => Boolean(this._sink && this._sink.active()),
			inserted: (rule) => this._sink?.inserted(rule),
			deleted: (rule) => this._sink?.deleted(rule),
		});
	}

	_execute(source) {
		this._ensureRuleHook();
		const scope = createScope(this._carried, (sink) => {
			this._sink = sink;
		});

		const script = document.createElement('script');
		script.dataset.resource = 'SeveritiumJS';
		script.__svScope = scope;
		script.textContent = wrapBundleSource(source, ++this._run);

		let parseError = null;
		const onError = (event) => {
			if (scope.started) return;
			parseError = event.error ?? new Error(event.message || 'Syntax error in dev bundle');
			event.preventDefault();
		};

		document.querySelectorAll('script[data-resource="SeveritiumJS"]').forEach((el) => el.remove());
		window.addEventListener('error', onError, true);
		(document.body || document.documentElement).appendChild(script);
		window.removeEventListener('error', onError, true);

		const failed = !scope.completed;
		const error = failed
			? (scope.error !== null && scope.error !== undefined
				? scope.error
				: (parseError ?? new Error('Bundle did not complete')))
			: null;
		if (failed) {
			scope.dispose();
		} else {
			this._scope = scope;
		}
		return error;
	}

	swap(source) {
		const startedAt = performance.now();
		const warnings = this._scope ? this._scope.dispose() : [];
		this._scope = null;

		const error = this._execute(source);
		let restored = false;
		if (error && this._good) {
			restored = this._execute(this._good) === null;
		} else if (!error) {
			this._good = source;
		}

		return {
			error,
			restored,
			warnings,
			ms: Math.round(performance.now() - startedAt),
		};
	}

	dispose() {
		const warnings = this._scope ? this._scope.dispose() : [];
		this._scope = null;
		return warnings;
	}
}
