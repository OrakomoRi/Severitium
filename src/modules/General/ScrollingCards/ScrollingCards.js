import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { bindInsert, createRuleWatcher } from '../../../libs/modules/StyleRuleInterceptor/StyleRuleInterceptor.js';

(function () {
	const COUNT_SELECTOR = '.ScrollingCardsComponentStyle-cardCount';

	const emptyWatcher = createRuleWatcher({
		values: ['rgba(255, 255, 255, 0.25)'],
		properties: ['background-color'],
	});

	function tagCount(el) {
		const isEmpty = Boolean(emptyWatcher.resolveElement(el)) || el.textContent?.trim() === '0';
		const next = isEmpty ? 'true' : '';
		if (el.getAttribute('data-empty') !== next) {
			el.setAttribute('data-empty', next);
		}
	}

	bindInsert(emptyWatcher, COUNT_SELECTOR, tagCount);
	watchElement(COUNT_SELECTOR, tagCount);
})();
