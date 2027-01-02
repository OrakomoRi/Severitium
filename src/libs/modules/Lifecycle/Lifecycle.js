/* global __svScope, __SEVERITIUM_DEV_HMR__ */

const HMR = typeof __SEVERITIUM_DEV_HMR__ === 'undefined' || __SEVERITIUM_DEV_HMR__;

/**
 * Dev hot-reload lifecycle scope for the current modules bundle run.
 * In production builds `__SEVERITIUM_DEV_HMR__` is `false`, so `scope` folds to `null`
 * and all HMR bookkeeping is dead-code-eliminated.
 */
export const scope = HMR && typeof __svScope !== 'undefined' ? __svScope : null;

/** Aborted when a dev hot-reload replaces this run; `undefined` in production. */
export const signal = scope?.signal;

/** Run `fn` before the next dev hot-reload; ignored in production. */
export function onDispose(fn) {
	scope?.onDispose(fn);
}

/** Mark a DOM node inserted by Severitium so a dev hot-reload removes it cleanly. */
export function own(node) {
	if (scope && node && node.dataset) {
		node.dataset.svOwned = '';
	}
	return node;
}

/** Read plain UI state carried over from the previous dev hot-reload run. */
export function carried(key) {
	return scope?.carried.get(key);
}

/** Store plain UI state for the next dev hot-reload run. */
export function carry(key, value) {
	scope?.carried.set(key, value);
}
