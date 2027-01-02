import { onDispose, own, signal } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	// Lobby chat category select selector
	const chatSelectSelector = '.ChatComponentStyle-channels .ChatComponentStyle-channelsSelect';
	const clanChannelSelector = '.ChatComponentStyle-channels .ChatComponentStyle-clanChannel';
	const boundClanChannels = new WeakSet();

	let activeSelect = null;
	let activeContainer = null;

	function cleanupChatSelect() {
		if (activeSelect) {
			activeSelect.destroy();
			activeSelect = null;
		}
		activeContainer = null;
	}

	/**
	 * Replaces the original select element with a custom dropdown menu
	 */
	function customChatLogic() {
		const originalSelectContainer = document.querySelector(chatSelectSelector);
		if (!originalSelectContainer || !originalSelectContainer.parentNode) return;

		if (
			activeContainer === originalSelectContainer &&
			activeSelect?.container?.isConnected
		) {
			return;
		}

		const originalSelect = originalSelectContainer.querySelector('select');
		if (!originalSelect) return;

		cleanupChatSelect();
		originalSelectContainer.parentNode
			.querySelectorAll(':scope > .breezium-select')
			.forEach(node => node.remove());

		const options = Array.from(originalSelect.options).map(option => ({
			name: option.textContent || '',
			value: option.value || ''
		}));

		const defaultOption = {
			name: originalSelect.options[originalSelect.selectedIndex]?.textContent || '',
			value: originalSelect.value || ''
		};

		const breeziumSelect = new BreeziumSelect(
			options,
			(selectedValue) => {
				originalSelect.value = selectedValue;
				originalSelect.dispatchEvent(new Event('change', { bubbles: true }));
			},
			defaultOption
		);

		breeziumSelect.render(originalSelectContainer.parentNode, originalSelectContainer.nextSibling);
		own(breeziumSelect.container);
		activeSelect = breeziumSelect;
		activeContainer = originalSelectContainer;

		const clanChannel = document.querySelector(clanChannelSelector);
		const selectedOption = breeziumSelect.selected;
		selectedOption.dataset.state = clanChannel?.dataset.state === 'selected' ? '' : 'selected';

		selectedOption.addEventListener('click', () => {
			const currentClanChannel = document.querySelector(clanChannelSelector);
			if (currentClanChannel?.dataset.state === 'selected') {
				originalSelect.value = selectedOption.dataset.value;
				originalSelect.dispatchEvent(new Event('change', { bubbles: true }));

				currentClanChannel.dataset.state = '';
				breeziumSelect.close();

				selectedOption.dataset.state = 'selected';
			}
		});

		if (clanChannel && !boundClanChannels.has(clanChannel)) {
			boundClanChannels.add(clanChannel);
			clanChannel.addEventListener('click', () => {
				const isSelected = clanChannel.dataset.state === 'selected';
				clanChannel.dataset.state = isSelected ? '' : 'selected';
				if (activeSelect?.selected) {
					activeSelect.selected.dataset.state = isSelected ? 'selected' : '';
					activeSelect.close();
				}
			}, { signal });
		}
	}

	onMutation(mutations => {
		let shouldMount = false;

		for (const { addedNodes, removedNodes } of mutations) {
			for (const node of removedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (activeContainer && (node === activeContainer || node.contains(activeContainer))) {
					cleanupChatSelect();
				}
			}

			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.matches(chatSelectSelector) || node.querySelector(chatSelectSelector)) {
					shouldMount = true;
				}
			}
		}

		if (activeContainer && !activeContainer.isConnected) {
			cleanupChatSelect();
		}

		if (shouldMount) {
			customChatLogic();
		}
	});

	customChatLogic();
	onDispose(cleanupChatSelect);
})();
