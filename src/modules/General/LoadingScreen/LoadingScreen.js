import { onDispose, own } from '../../../libs/modules/Lifecycle/Lifecycle.js';
import { onMutation } from '../../../libs/modules/MutationHandler/MutationHandler.js';

(function () {
	const PROGRESS_SELECTOR = '.ApplicationLoaderComponentStyle-loader, .progress, .LobbyLoaderComponentStyle-loaderContainer img, #preloader .progress';
	const LOADER_SELECTOR = '.ApplicationLoaderComponentStyle-container.-background, .LobbyLoaderComponentStyle-container';

	const STAR_COLORS = ['#ffffff', '#fec777', '#498fb3', '#77fee1', '#fa8072'];
	const STAR_PATH = new Path2D('M1 .5C.72.5.5.28.5 0 .5.28.28.5 0 .5.28.5.5.72.5 1 .5.72.72.5 1 .5');
	const STAR_DENSITY = 8000; // canvas pixels per star
	const SMOOTHNESS_FACTOR = 50;
	const BASE_ACCELERATION = 0.5;

	/** Active starfield state of each animated loader (`{ rafId, resizeObserver, canvas, container }`). */
	const activeLoaders = new WeakMap();
	const activeLoaderElements = new Set();

	/** Random number in [min, max) rounded to `precision` decimals. */
	function randomNum(min, max, precision) {
		return parseFloat((Math.random() * (max - min) + min).toFixed(precision));
	}

	/** A star that flies out from around the center of the canvas, speeding up, until it leaves it. */
	class Star {
		constructor(canvas, stars) {
			this.canvas = canvas;
			this.stars = stars;
			this.X = canvas.width / 2;
			this.Y = canvas.height / 2;
			this.SX = Math.random() * 10 - 5;
			this.SY = Math.random() * 10 - 5;

			const start = Math.max(canvas.width, canvas.height);
			this.X += (this.SX * start) / 10;
			this.Y += (this.SY * start) / 10;

			this.C = STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)];
			this.scale = randomNum(2, 8, 2);
			this.stars.add(this);
		}

		/** Move by the time elapsed since the last frame (`delta`, in seconds) and draw. */
		draw(delta, ctx) {
			delta *= 60;
			this.X += this.SX * delta;
			this.Y += this.SY * delta;

			this.SX += (this.SX / (SMOOTHNESS_FACTOR / BASE_ACCELERATION)) * delta;
			this.SY += (this.SY / (SMOOTHNESS_FACTOR / BASE_ACCELERATION)) * delta;

			if (
				this.X < -this.scale * 10 || this.X > this.canvas.width ||
				this.Y < -this.scale * 10 || this.Y > this.canvas.height
			) {
				this.stars.delete(this);
			}

			ctx.setTransform(this.scale, 0, 0, this.scale, this.X, this.Y);
			ctx.fillStyle = this.C;
			ctx.fill(STAR_PATH);
		}
	}

	/** Fill a loader with a starfield canvas that keeps its size and density while it is shown. */
	function animatedBackground(backgroundElement) {
		if (activeLoaders.has(backgroundElement)) return;
		const stars = new Set();

		const canvas = document.createElement('canvas');
		canvas.className = 'severitium-star-canvas';

		const canvasContainer = document.createElement('div');
		canvasContainer.className = 'severitium-star-canvas-container';
		own(canvasContainer);

		backgroundElement.append(canvasContainer);
		canvasContainer.append(canvas);

		let width = backgroundElement.clientWidth || window.innerWidth;
		let height = backgroundElement.clientHeight || window.innerHeight;
		canvas.width = width;
		canvas.height = height;

		const ctx = canvas.getContext('2d', { alpha: false });
		if (!ctx) {
			canvasContainer.remove();
			return;
		}

		let resizeObserver = null;
		if (typeof ResizeObserver === 'function') {
			resizeObserver = new ResizeObserver(entries => {
				const rect = entries[0]?.contentRect;
				if (!rect) return;
				const nextW = Math.round(rect.width);
				const nextH = Math.round(rect.height);
				if (nextW > 0 && nextH > 0 && (nextW !== width || nextH !== height)) {
					width = nextW;
					height = nextH;
					canvas.width = width;
					canvas.height = height;
				}
			});
			resizeObserver.observe(backgroundElement);
		}

		const state = { rafId: 0, resizeObserver, canvas, container: canvasContainer };
		activeLoaders.set(backgroundElement, state);
		activeLoaderElements.add(backgroundElement);

		let lastTime = performance.now();

		function draw(currentTime) {
			if (!backgroundElement.isConnected || !canvas.isConnected) {
				animatedBackgroundDelete(backgroundElement);
				return;
			}

			const starsToDraw = (width * height) / STAR_DENSITY;
			const delta = Math.min(Math.max((currentTime - lastTime) / 1000, 0), 0.1);
			lastTime = currentTime;

			ctx.setTransform(1, 0, 0, 1, 0, 0);
			ctx.fillStyle = '#000000';
			ctx.fillRect(0, 0, width, height);

			while (stars.size < starsToDraw) new Star(canvas, stars);
			for (const star of stars) star.draw(delta, ctx);

			state.rafId = requestAnimationFrame(draw);
		}

		state.rafId = requestAnimationFrame(draw);
	}

	/** Stop the starfield of a loader and release its canvas backing store. */
	function animatedBackgroundDelete(backgroundElement) {
		activeLoaderElements.delete(backgroundElement);
		const state = activeLoaders.get(backgroundElement);
		if (state) {
			cancelAnimationFrame(state.rafId);
			state.resizeObserver?.disconnect();
			state.canvas.width = 0;
			state.canvas.height = 0;
			state.container.remove();
			activeLoaders.delete(backgroundElement);
			return;
		}
		backgroundElement.querySelector('.severitium-star-canvas-container')?.remove();
	}

	/** Replace the game's progress bar with Severitium's without detaching React-owned nodes. */
	function replaceOriginalProgress(element) {
		if (!element?.parentElement || element.dataset.severitiumProgress === '1') return;
		element.dataset.severitiumProgress = '1';
		element.classList.add('severitium-hidden-progress');

		const parent = element.parentElement;
		if (parent.querySelector(':scope > .severitium-progress')) return;

		const newProgress = document.createElement('div');
		newProgress.className = 'severitium-progress';
		own(newProgress);
		if (element.style.bottom) newProgress.style.bottom = element.style.bottom;
		newProgress.append(document.createElement('div'));
		parent.append(newProgress);
	}

	/** Remove our custom progress bar when the game removes its original progress node. */
	function removeProgress(parent) {
		parent?.querySelector?.(':scope > .severitium-progress')?.remove();
	}

	onMutation(mutations => {
		for (const { target, addedNodes, removedNodes } of mutations) {
			for (const node of addedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.matches(LOADER_SELECTOR)) animatedBackground(node);
				node.querySelectorAll(LOADER_SELECTOR).forEach(animatedBackground);

				if (node.matches(PROGRESS_SELECTOR)) replaceOriginalProgress(node);
				node.querySelectorAll(PROGRESS_SELECTOR).forEach(replaceOriginalProgress);
			}

			for (const node of removedNodes) {
				if (node.nodeType !== Node.ELEMENT_NODE) continue;
				if (node.matches(LOADER_SELECTOR)) animatedBackgroundDelete(node);
				node.querySelectorAll(LOADER_SELECTOR).forEach(animatedBackgroundDelete);

				if (node.matches(PROGRESS_SELECTOR) || node.querySelector(PROGRESS_SELECTOR)) {
					removeProgress(target);
				}
			}
		}
	});

	document.querySelectorAll(LOADER_SELECTOR).forEach(animatedBackground);
	document.querySelectorAll(PROGRESS_SELECTOR).forEach(replaceOriginalProgress);

	onDispose(() => {
		for (const el of [...activeLoaderElements]) {
			animatedBackgroundDelete(el);
		}
		document.querySelectorAll('[data-severitium-progress="1"]').forEach((el) => {
			delete el.dataset.severitiumProgress;
			el.classList.remove('severitium-hidden-progress');
		});
	});
})();
