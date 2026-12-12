(function () {
	const BUTTON_SELECTOR = '.SuperMissionComponentStyle-descriptionSuperMission div.SuperMissionComponentStyle-buttonCollect';

	// Cursor position over the super mission's collect button, written to CSS variables once per frame
	let lastX = 0, lastY = 0;
	let ticking = false;

	document.body.addEventListener('mousemove', (e) => {
		const button = e.target.closest(BUTTON_SELECTOR);
		if (!button) return;

		const rect = button.getBoundingClientRect();
		const x = e.clientX - rect.left;
		const y = e.clientY - rect.top;

		if (x !== lastX || y !== lastY) {
			lastX = x;
			lastY = y;

			if (!ticking) {
				ticking = true;
				requestAnimationFrame(() => {
					button.style.setProperty('--severitium-superquest-button-x', `${lastX}px`);
					button.style.setProperty('--severitium-superquest-button-y', `${lastY}px`);
					ticking = false;
				});
			}
		}
	}, { passive: true });
})();