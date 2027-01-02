/* global __svScope */

/**
 * Dev hot-reload lifecycle scope for the current modules bundle run.
 * In production builds `__svScope` is undefined and all helpers are zero-cost no-ops.
 */
export const scope = typeof __svScope === 'undefined' ? null : __svScope;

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
