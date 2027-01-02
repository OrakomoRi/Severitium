import { signal } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const CARD_SELECTOR = '.ProBattlesComponentStyle-scrollBattlePick .modeLimitIcon';
	const CARD_NAME_SELECTOR = `${CARD_SELECTOR} > div:not(.BattleCardComponentStyle-mapName) .BattleCardComponentStyle-containerTicker > span`;
	const TABLE_SELECTOR = '.ProBattlesComponentStyle-table';
	const ROW_SELECTOR = `${TABLE_SELECTOR} > tbody > tr.modeLimitIcon`;
	const ROW_OPTIONS_SELECTOR = ':scope > .ProBattlesComponentStyle-cellName > :is(.ProBattlesComponentStyle-iconOptions, .ProBattlesComponentStyle-noSettingsOption)';

	// Battle name colors of a tile (selected tiles are tagged separately via their outline)
	const NAME_STATE_MAP = new Map([
		['rgb(255, 188, 9)', 'own'],
		['rgb(175, 115, 225)', 'low'],
		['rgb(48, 213, 200)', 'high'],
		['rgb(223, 190, 255)', 'seen'],
	]);

	// Row background colors: suspicion level tints (any opacity) and the dimmed "already seen" fill
	const ROW_STATE_MAP = new Map([
		['rgba(175, 115, 225', 'low'],
		['rgba(48, 213, 200', 'high'],
		['rgba(255, 255, 255, 0.05)', 'seen'],
	]);

	const nameWatcher = createRuleWatcher({
		values: [...NAME_STATE_MAP.keys()],
		properties: ['color'],
	});

	const rowWatcher = createRuleWatcher({
		values: [...ROW_STATE_MAP.keys()],
		properties: ['background-color'],
	});

	const selectedWatcher = createRuleWatcher({
		values: ['rgb(118, 255, 51) 0em 0em 0em 2px'],
		properties: ['box-shadow'],
	});

	function setAttrIfChanged(el, name, value) {
		if (el.getAttribute(name) !== value) {
			el.setAttribute(name, value);
		}
	}

	function tagSelection(el) {
		setAttrIfChanged(el, 'data-selected', selectedWatcher.resolveElement(el) ? 'true' : '');
	}

	function tagCard(card) {
		tagSelection(card);
		const name = card.querySelector(':scope > div:not(.BattleCardComponentStyle-mapName) .BattleCardComponentStyle-containerTicker > span');
		const raw = name ? nameWatcher.resolveElement(name) : '';
		setAttrIfChanged(card, 'data-state', raw ? NAME_STATE_MAP.get(raw) : '');
	}

	function tagCardFromName(name) {
		const card = name.closest('.modeLimitIcon');
		if (card) tagCard(card);
	}

	function tagRow(row) {
		tagSelection(row);
		const raw = rowWatcher.resolveElement(row);
		setAttrIfChanged(row, 'data-state', raw ? ROW_STATE_MAP.get(raw) : '');
	}

	bindInsert(nameWatcher, CARD_NAME_SELECTOR, tagCardFromName);
	bindInsert(selectedWatcher, CARD_SELECTOR, tagCard);
	bindInsert(selectedWatcher, ROW_SELECTOR, tagRow);
	bindInsert(rowWatcher, ROW_SELECTOR, tagRow);

	/*
	 * Rows swap the battle name for its options while hovered (React `isOvered` state).
	 * When the hovered cell is replaced under the cursor, the browser drops the next `mouseout`
	 * for the detached node, React never sees the row's `mouseleave`, and the row stays stuck
	 * showing options. Listeners are attached directly to the mounted battle table (zero global
	 * document listeners) so they run only while the rows view is open and are GC'd on unmount.
	 */
	const boundTables = new WeakSet();

	function bindTableHoverFix(table) {
		if (boundTables.has(table)) return;
		boundTables.add(table);

		const pendingRows = new Set();
		let cleanupFrame = 0;

		function releaseRow(row) {
			if (!row.isConnected) {
				pendingRows.delete(row);
				return;
			}
			if (row.matches(':hover')) return;
			if (row.querySelector(ROW_OPTIONS_SELECTOR)) {
				row.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: row.parentElement }));
				pendingRows.delete(row);
			}
		}

		function flushPendingRows() {
			cleanupFrame = 0;
			for (const row of pendingRows) {
				releaseRow(row);
				if (!row.matches(':hover')) pendingRows.delete(row);
			}
		}

		function scheduleCleanup() {
			if (!cleanupFrame && pendingRows.size) {
				cleanupFrame = requestAnimationFrame(flushPendingRows);
			}
		}

		table.addEventListener('mouseover', ({ target }) => {
			const currentRow = target instanceof Element ? target.closest(ROW_SELECTOR) : null;
			for (const row of pendingRows) {
				if (row !== currentRow) releaseRow(row);
			}
			if (currentRow) pendingRows.add(currentRow);
			if (pendingRows.size > (currentRow ? 1 : 0)) scheduleCleanup();
		}, { passive: true, signal });

		table.addEventListener('mouseleave', () => {
			for (const row of pendingRows) releaseRow(row);
			if (pendingRows.size) scheduleCleanup();
		}, { passive: true, signal });

		const scrollHost = table.closest('.ScrollBarStyle-itemsWrapper, .ProBattlesComponentStyle-scrollBattlePick') || table;
		const onScroll = () => {
			if (!table.isConnected) {
				scrollHost.removeEventListener('scroll', onScroll, { capture: true });
				pendingRows.clear();
				return;
			}
			if (pendingRows.size) scheduleCleanup();
		};
		scrollHost.addEventListener('scroll', onScroll, { capture: true, passive: true, signal });
	}

	watchElement(CARD_SELECTOR, tagCard);
	watchElement(CARD_NAME_SELECTOR, tagCardFromName);
	watchElement(ROW_SELECTOR, tagRow);
	watchElement(TABLE_SELECTOR, bindTableHoverFix, { attributeFilter: [] });
})();
