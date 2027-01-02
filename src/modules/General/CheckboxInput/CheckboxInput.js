import { signal } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { watchElement } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const INPUT_SELECTOR = '.CheckBoxStyle-checkbox input[type="checkbox"]';
	const ROW_LABEL_SELECTOR = '.BattleOptionsSectionComponentStyle-checkBoxSettingsCreateBattle label[for], .CheckBoxComponentStyle-oneSetting label[for]';

	// Tracks the last rendered checked state per row container so checkboxes remounted by React on
	// click (e.g. Battle Creation options) still animate smoothly without animating on initial mount.
	const lastCheckedByContainer = new WeakMap();

	// The game sets `htmlFor` on option row labels (and increments it on re-render) without setting
	// the matching `id` on the sibling checkbox input, so clicking the text label never toggles it.
	function syncInputFromLabel(label) {
		const htmlFor = label.getAttribute('for');
		if (!htmlFor) return;
		const row = label.parentElement?.parentElement;
		const input = row?.querySelector(INPUT_SELECTOR);
		if (input && input.id !== htmlFor) {
			input.id = htmlFor;
		}
	}

	function onInputMounted(input) {
		const container = input.closest('.CheckBoxStyle-checkbox')?.parentElement;
		if (!container) return;

		const label = container.querySelector('label[for]');
		if (label) syncInputFromLabel(label);

		const prev = lastCheckedByContainer.get(container);
		const next = input.checked;
		lastCheckedByContainer.set(container, next);

		if (prev !== undefined && prev !== next) {
			input.dataset.animate = next ? 'on' : 'off';
			const track = input.nextElementSibling;
			if (track) {
				track.addEventListener('animationend', () => {
					delete input.dataset.animate;
				}, { once: true });
			}
		}

		// Keep `lastCheckedByContainer` synced for in-place toggles (Settings, Entrance) without
		// overwriting `prev` when React synchronously unmounts the old input on click.
		input.addEventListener('change', () => {
			queueMicrotask(() => {
				if (input.isConnected) lastCheckedByContainer.set(container, input.checked);
			});
		}, { signal });
	}

	watchElement(ROW_LABEL_SELECTOR, syncInputFromLabel, { attributeFilter: ['for'] });
	watchElement(INPUT_SELECTOR, onInputMounted, { attributeFilter: [] });
})();
