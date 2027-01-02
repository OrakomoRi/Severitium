import { onDispose } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const ICON_SELECTOR = '.HeaderComponentStyle-enableIconLinksComponentShowed';
	const BLINK_INTERVAL = 250; // ms

	const ICON_MARKUP = `
		<svg class="severitium-link-rects" viewBox="0 0 30 30" xmlns="http://www.w3.org/2000/svg">
			${Array.from({ length: 9 }, (_, i) => `<rect x="${(i % 3) * 11}" y="${Math.floor(i / 3) * 11}" width="8" height="8" rx="1"/>`).join('')}
		</svg>
	`;

	/** Random integer in [min, max) other than `lastIndex`. */
	function randomInt(min, max, lastIndex) {
		let index;
		do {
			index = Math.floor(Math.random() * (max - min)) + min;
		} while (index === lastIndex);
		return index;
	}

	/** Replace the links icon with a 3×3 grid whose squares light up one at a time while hovered. */
	function changeEntranceLinksIcon() {
		const icon = document.querySelector(ICON_SELECTOR);
		if (!icon || icon.querySelector('.severitium-link-rects')) return;

		const originalNodes = [...icon.childNodes];
		const template = document.createElement('template');
		template.innerHTML = ICON_MARKUP;
		const svg = template.content.querySelector('.severitium-link-rects');
		if (!svg) return;

		icon.replaceChildren(svg);
		const rects = [...svg.querySelectorAll('rect')];
		let interval = 0;

		onDispose(() => {
			clearInterval(interval);
			interval = 0;
			if (svg.isConnected) {
				icon.replaceChildren(...originalNodes);
			}
		});

		svg.addEventListener('mouseenter', () => {
			clearInterval(interval);
			let lastIndex = -1;
			interval = setInterval(() => {
				if (!svg.isConnected) {
					clearInterval(interval);
					interval = 0;
					return;
				}
				lastIndex = randomInt(0, rects.length, lastIndex);
				rects.forEach((rect, i) => {
					if (i === lastIndex) rect.setAttribute('fill', 'var(--severitium-main-color)');
					else rect.removeAttribute('fill');
				});
			}, BLINK_INTERVAL);
		});

		svg.addEventListener('mouseleave', () => {
			clearInterval(interval);
			interval = 0;
			for (const rect of rects) rect.removeAttribute('fill');
		});
	}

	onMutation(mutations => {
		for (const { addedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.matches(ICON_SELECTOR) || node.querySelector(ICON_SELECTOR)) changeEntranceLinksIcon();
			}
		}
	});

	changeEntranceLinksIcon();
})();
