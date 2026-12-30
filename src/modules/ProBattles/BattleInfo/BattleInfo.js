import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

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

	function tagCopyFromText(text) {
		const block = text.closest(COPY_BLOCK_SELECTOR);
		if (block?.querySelector('p') === text) tagCopyBlock(block);
	}

	function tagReportLink(link) {
		const disabled = disabledReportWatcher.resolveElement(link);
		setAttrIfChanged(link, 'data-state', disabled ? 'disabled' : '');
		const row = link.closest('.BattleInfoComponentStyle-customOptions');
		if (row) setAttrIfChanged(row, 'data-state', disabled ? 'disabled' : '');
	}

	bindInsert(copiedWatcher, `${COPY_BLOCK_SELECTOR} p`, tagCopyFromText);
	bindInsert(disabledReportWatcher, REPORT_LINK_SELECTOR, tagReportLink);

	watchElement(COPY_BLOCK_SELECTOR, tagCopyBlock);
	watchElement(`${COPY_BLOCK_SELECTOR} p`, tagCopyFromText);
	watchElement(REPORT_LINK_SELECTOR, tagReportLink);
})();
