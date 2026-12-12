import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	/** Paint the track of a range input up to its current value. */
	function updateRangeBackground(rangeInput) {
		const min = parseFloat(rangeInput.min) || 0;
		const max = parseFloat(rangeInput.max) || 100;
		const val = parseFloat(rangeInput.value) || 0;
		const percentage = ((val - min) / (max - min)) * 100;
		rangeInput.style.background = `linear-gradient(to right, var(--severitium-main-color) ${percentage}%, var(--severitium-gray-color) ${percentage}%)`;
	}

	// The game mirrors the slider position into the `value` attribute
	watchElement('input[type="range"].InputRangeComponentStyle-range', updateRangeBackground, { attributeFilter: ['value'] });
})();
