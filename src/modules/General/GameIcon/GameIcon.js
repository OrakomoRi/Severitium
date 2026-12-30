import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const ICON_SELECTOR = '.-backgroundImageContain';
	const SHOP_ITEM_SELECTOR = '.ShopCategoryOfferSectionStyle-containerItem > div > div[class*=\'item\'i]';
	// `…/<four octal parts>/<version>/<file>` at the end of a resource URL
	const RESOURCE_PATH_RE = /(?:^|\/)([0-7]+\/[0-7]+\/[0-7]+\/[0-7]+)\/[^/]+\/([^/]+)$/;
	const OCTAL_PART_RE = /^[0-7]+$/;
	const CSS_URL_RE = /url\(["']?([^"')]+)["']?\)/;

	/**
	 * Decode a resource path of four octal parts into the game's 64-bit resource id: the first part is
	 * the high 32 bits, the other three are shifted by 16, 8 and 0 bits into the low 32.
	 *
	 * @param {string} path - e.g. `556/42713/122/201`
	 * @returns {string|null}
	 */
	function getResourceID(path) {
		const parts = path.replace(/^\/|\/$/g, '').split('/');
		if (parts.length !== 4 || parts.some(part => !OCTAL_PART_RE.test(part))) return null;
		const parsed = parts.map(part => parseInt(part, 8));
		if (parsed.some(n => !Number.isSafeInteger(n))) return null;
		const [high, part1, part2, part3] = parsed;
		const low = ((part1 << 16) | (part2 << 8) | part3) >>> 0;
		return ((BigInt(high) << 32n) | BigInt(low)).toString();
	}

	// Icons to tag, by resource id and file name
	const ICONS = [
		{ id: getResourceID('556/42713/122/201'), file: 'image.webp', className: 'BackgroundImageComponentStyle-starIcon' },
		{ id: getResourceID('633/135565/247/307'), file: 'image.svg', className: 'BackgroundImageComponentStyle-xpIcon' },
	];

	/** Tag an image whose background is one of `ICONS` with that icon's class; shop items are left alone. */
	function processElement(el) {
		if (el.closest(SHOP_ITEM_SELECTOR)) return;

		const url = getComputedStyle(el).backgroundImage.match(CSS_URL_RE)?.[1];
		const [, path, file] = url?.match(RESOURCE_PATH_RE) || [];
		if (!path) return;

		const id = getResourceID(path);
		const icon = ICONS.find(icon => icon.id === id && icon.file === file);
		if (icon) el.classList.add(icon.className);
	}

	onMutation(mutations => {
		for (const { addedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.classList.contains('-backgroundImageContain')) processElement(node);
				node.querySelectorAll(ICON_SELECTOR).forEach(processElement);
			}
		}
	});

	document.querySelectorAll(ICON_SELECTOR).forEach(processElement);
})();
