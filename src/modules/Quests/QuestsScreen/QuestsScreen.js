import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const BUTTON_SELECTOR = '.SuperMissionComponentStyle-descriptionSuperMission div.SuperMissionComponentStyle-buttonCollect';

	function attachPointerGlow(button) {
		if (button.dataset.severitiumGlowBound === 'true') return;
		button.dataset.severitiumGlowBound = 'true';

		let lastX = 0;
		let lastY = 0;
		let ticking = false;

		button.addEventListener('mousemove', (e) => {
			const rect = button.getBoundingClientRect();
			const x = e.clientX - rect.left;
			const y = e.clientY - rect.top;

			if (x === lastX && y === lastY) return;
			lastX = x;
			lastY = y;

			if (!ticking) {
				ticking = true;
				requestAnimationFrame(() => {
					ticking = false;
					if (!button.isConnected) return;
					button.style.setProperty('--severitium-superquest-button-x', `${lastX}px`);
					button.style.setProperty('--severitium-superquest-button-y', `${lastY}px`);
				});
			}
		}, { passive: true });
	}

	watchElement(BUTTON_SELECTOR, attachPointerGlow, { attributeFilter: [] });
})();
