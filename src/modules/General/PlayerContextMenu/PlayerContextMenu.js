import { own } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const MENU_SELECTOR = '.ContextMenuStyle-menu';
	const RED_TEXT_COLOR = 'rgb(255, 124, 124)';

	/**
	 * Copies of open menus by id, kept to play a closing animation after the game removes the
	 * original; each copy is dropped once its animation ends.
	 *
	 * @type {Map<string, HTMLElement>}
	 */
	const clonedModals = new Map();

	/** Class each menu item by its text color, so CSS can give red (destructive) items their own hover. */
	function configureElementHover(contextMenu) {
		for (const span of contextMenu.querySelectorAll(':scope > div > span')) {
			const item = span.parentElement;
			item.classList.add(getComputedStyle(span).color === RED_TEXT_COLOR ? 'red' : 'normal');
		}
	}

	/** Keep a copy of a just-opened menu, linked to the original through `data-mid`. */
	function cloneModal(modal) {
		const realContextMenu = findMenu(modal);
		if (!realContextMenu) return;

		const clonedModal = modal.cloneNode(true);
		clonedModal.classList.add('cloned');
		own(clonedModal);

		const contextMenu = findMenu(clonedModal);
		const modalId = crypto.randomUUID();

		if (contextMenu) {
			contextMenu.dataset.clone = 'true';
			contextMenu.dataset.mid = modalId;
			clonedModals.set(modalId, clonedModal);
		}
		realContextMenu.dataset.mid = modalId;
	}

	/** Put the copy of a closed menu back and remove it when its fade-out animation ends. */
	function applyFadeOutAnimation(modalId) {
		const clonedModal = clonedModals.get(modalId);
		if (!clonedModal) return;

		const modalRoot = document.getElementById('modal-root');
		if (!modalRoot) {
			clonedModals.delete(modalId);
			return;
		}

		modalRoot.appendChild(clonedModal);

		const cleanup = () => {
			if (!clonedModals.has(modalId)) return;
			clonedModals.delete(modalId);
			clonedModal.remove();
		};

		const contextMenu = findMenu(clonedModal);
		if (contextMenu && contextMenu.dataset.clone === 'true' && contextMenu.dataset.mid === modalId) {
			contextMenu.classList.add('fadeOutDown');
			contextMenu.addEventListener('animationend', cleanup, { once: true });
			setTimeout(cleanup, 600);
		} else {
			cleanup();
		}
	}

	/** The context menu inside `node`, or `node` itself when it is one. */
	function findMenu(node) {
		return node.querySelector(MENU_SELECTOR) || (node.classList.contains('ContextMenuStyle-menu') ? node : null);
	}

	onMutation(mutations => {
		for (const { addedNodes, removedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE || node.classList.contains('cloned')) continue;
				const contextMenu = findMenu(node);
				if (contextMenu) {
					configureElementHover(contextMenu);
					cloneModal(node);
				}
			}

			for (const node of removedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE || node.classList.contains('cloned')) continue;
				const modalId = findMenu(node)?.getAttribute('data-mid');
				if (modalId) applyFadeOutAnimation(modalId);
			}
		}
	});
})();
