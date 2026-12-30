import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';
import { _detectLanguage } from '../../../utils/_detectLanguage.js';

(() => {
	'use strict';

	// Sibling element directly following the loading tip container in ApplicationLoaderComponent
	const HELP_TIP_SELECTOR = '.ApplicationLoaderComponentStyle-helpChangeTip, .ApplicationLoaderComponentStyle-helpChangeTipMob';
	const TIP_CHANCE = 0.12;

	/**
	 * Custom tips text for supported languages (DOM-only, never mutates Tanki's tips.data or localStorage.setItem).
	 * @type {Object.<string, string>}
	 */
	const CUSTOM_TIPS = {
		en: 'Thanks for using Severitium! <3',
		ru: 'Спасибо за использование Severitium! <3',
		uk: 'Дякуємо за використання Severitium! <3',
		nl: 'Bedankt voor het gebruik van Severitium! <3',
		hy: 'Շնորհակալություն Severitium-ը օգտագործելու համար: <3',
		pl: 'Dziękujemy za korzystanie z Severitium! <3',
		pt: 'Obrigado por usar Severitium! <3',
		de: 'Danke, dass du Severitium benutzt! <3',
		ja: 'Severitiumをご利用いただきありがとうございます！<3',
		es: '¡Gracias por usar Severitium! <3',
		fr: "Merci d'utiliser Severitium ! <3",
		tr: 'Severitium kullandığınız için teşekkürler! <3',
		cs: 'Děkujeme, že používáte Severitium! <3',
		hi: 'Severitium का उपयोग करने के लिए धन्यवाद! <3',
	};

	const seenTipSpans = new WeakSet();

	function maybeShowCustomTip(helpEl) {
		const tipSpan = helpEl.previousElementSibling?.querySelector(':scope > span');
		if (!tipSpan || seenTipSpans.has(tipSpan)) return;
		seenTipSpans.add(tipSpan);

		if (Math.random() >= TIP_CHANCE) return;

		const tipText = CUSTOM_TIPS[_detectLanguage()] || CUSTOM_TIPS.en;
		if (tipSpan.firstChild?.nodeType === Node.TEXT_NODE) {
			tipSpan.firstChild.nodeValue = tipText;
		} else {
			tipSpan.textContent = tipText;
		}
	}

	watchElement(HELP_TIP_SELECTOR, maybeShowCustomTip, { attributeFilter: [] });
})();