import { signal } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const CONTAINER_SELECTOR = '.SuperMissionComponentStyle-descriptionSuperMission';
	const BUTTON_SELECTOR = `${CONTAINER_SELECTOR} div.SuperMissionComponentStyle-buttonCollect`;
	const boundContainers = new WeakSet();

	function attachPointerGlow(container) {
		if (boundContainers.has(container)) return;
		boundContainers.add(container);

		let activeButton = null;
		let lastX = 0;
		let lastY = 0;
		let ticking = false;

		container.addEventListener('mousemove', (e) => {
			const button = e.target.closest(BUTTON_SELECTOR);
			if (!button) return;

			const rect = button.getBoundingClientRect();
			const x = e.clientX - rect.left;
			const y = e.clientY - rect.top;

			if (button === activeButton && x === lastX && y === lastY) return;
			activeButton = button;
			lastX = x;
			lastY = y;

			if (!ticking) {
				ticking = true;
				requestAnimationFrame(() => {
					ticking = false;
					if (!activeButton || !activeButton.isConnected) return;
					activeButton.style.setProperty('--severitium-superquest-button-x', `${lastX}px`);
					activeButton.style.setProperty('--severitium-superquest-button-y', `${lastY}px`);
				});
			}
		}, { passive: true, signal });
	}

	watchElement(CONTAINER_SELECTOR, attachPointerGlow, { attributeFilter: [] });
})();
