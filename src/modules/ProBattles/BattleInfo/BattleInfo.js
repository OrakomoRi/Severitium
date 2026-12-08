import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const COPY_BLOCK_SELECTOR = '.BattleInfoComponentStyle-invite > div:first-child';
	const REPORT_LINK_SELECTOR = '.BattleInfoComponentStyle-customOptions > div > a.BattleInfoComponentStyle-linkCustomOptions';

	const copiedWatcher = createRuleWatcher({
		values: ['rgb(162, 255, 106)'],
		properties: ['color'],
	});

	const disabledReportWatcher = createRuleWatcher({
		values: ['rgb(188, 188, 188)'],
		properties: ['color'],
	});

	function setAttrIfChanged(el, name, value) {
		if (el.getAttribute(name) !== value) {
			el.setAttribute(name, value);
		}
	}

	function tagCopyBlock(block) {
		const text = block.querySelector('p');
		const copied = text && copiedWatcher.resolveElement(text);
		setAttrIfChanged(block, 'data-state', copied ? 'copied' : '');
	}

	function tagReportLink(link) {
		const disabled = disabledReportWatcher.resolveElement(link);
		setAttrIfChanged(link, 'data-state', disabled ? 'disabled' : '');
		const row = link.closest('.BattleInfoComponentStyle-customOptions');
		if (row) setAttrIfChanged(row, 'data-state', disabled ? 'disabled' : '');
	}

	copiedWatcher.onInsert(({ selector }) => {
		if (selector.includes(':')) return;
		try {
			for (const block of document.querySelectorAll(COPY_BLOCK_SELECTOR)) {
				const text = block.querySelector('p');
				if (text && text.matches(selector)) tagCopyBlock(block);
			}
		} catch (e) {
			// invalid selector — skip
		}
	});

	disabledReportWatcher.onInsert(({ selector }) => {
		if (selector.includes(':')) return;
		try {
			for (const link of document.querySelectorAll(REPORT_LINK_SELECTOR)) {
				if (link.matches(selector)) tagReportLink(link);
			}
		} catch (e) {
			// invalid selector — skip
		}
	});

	watchElement(COPY_BLOCK_SELECTOR, tagCopyBlock);
	watchElement(REPORT_LINK_SELECTOR, tagReportLink);
})();
