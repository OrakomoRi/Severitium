import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const BUTTON_SELECTOR = '.MainScreenComponentStyle-playButtonContainer';
	const DISABLED_CLASS = 'MainScreenComponentStyle-disabledButtonPlay';
	const STEP_DELAY = 1250; // ms between background moves
	const MAX_STEP = 35; // largest move per step, in percent

	// Last background position, carried over to the next button the game renders
	let prevX = 10;
	let prevY = 25;

	/** Buttons whose background is drifting, with the timer of the next step. */
	const running = new Map();

	/** Random integer in [min, max] no further than `maxDifference` from `prev`. */
	function getRandomInRange(min, max, prev, maxDifference) {
		const low = Math.max(min, prev - maxDifference);
		const high = Math.min(max, prev + maxDifference);
		return Math.floor(Math.random() * (high - low + 1)) + low;
	}

	/** Drift the background of a disabled play button until it is enabled or leaves the document. */
	function startAnimation(button) {
		if (running.has(button)) return;

		function step() {
			if (!button.isConnected) {
				running.delete(button);
				return;
			}
			// Enabled: the class watcher calls stopAnimation()
			if (!button.classList.contains(DISABLED_CLASS)) return;

			prevX = getRandomInRange(0, 100, prevX, MAX_STEP);
			prevY = getRandomInRange(0, 100, prevY, MAX_STEP);
			button.style.transition = 'background-position 0.75s ease';
			button.style.backgroundPosition = `${prevX}% ${prevY}%`;

			running.set(button, setTimeout(() => requestAnimationFrame(step), STEP_DELAY));
		}

		running.set(button, 0);
		requestAnimationFrame(step);
	}

	/** Stop the drift and keep the background where it ended. */
	function stopAnimation(button) {
		clearTimeout(running.get(button));
		running.delete(button);
		button.style.backgroundPosition = `${prevX}% ${prevY}%`;
	}

	watchElement(BUTTON_SELECTOR, button => {
		if (button.classList.contains(DISABLED_CLASS)) startAnimation(button);
		else if (running.has(button)) stopAnimation(button);
	});
})();
