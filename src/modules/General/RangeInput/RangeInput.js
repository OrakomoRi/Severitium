import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	/** Paint the track of a range input up to its current value. */
	function updateRangeBackground(rangeInput) {
		const parsedMin = parseFloat(rangeInput.min);
		const parsedMax = parseFloat(rangeInput.max);
		const parsedVal = parseFloat(rangeInput.value);
		const min = Number.isFinite(parsedMin) ? parsedMin : 0;
		const max = Number.isFinite(parsedMax) ? parsedMax : 100;
		const val = Number.isFinite(parsedVal) ? parsedVal : min;
		const span = max - min;
		const percentage = span > 0 ? Math.max(0, Math.min(100, ((val - min) / span) * 100)) : 0;
		rangeInput.style.background = `linear-gradient(to right, var(--severitium-main-color) ${percentage}%, var(--severitium-gray-color) ${percentage}%)`;
	}

	// The game mirrors the slider position into the `value` attribute
	watchElement('input[type="range"].InputRangeComponentStyle-range', updateRangeBackground, { attributeFilter: ['value'] });
})();
