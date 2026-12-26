const STYLE_WAIT_MS = 50;
const STYLE_TRIES = 20;

/**
 * Obsidian hides a tab while another one is in front of it, and nothing in it
 * can be scrolled or measured then. A view drawn there would come back scrolled
 * to the top, so it waits until it's on screen again. The same goes for a view
 * that's open while the plugin is turned on: its styles load a moment later.
 */
export class WhenShown {
	private waiting = false;
	private tries = 0;
	private timer: number | undefined;
	private readonly observer: ResizeObserver;

	constructor(
		private readonly el: HTMLElement,
		private readonly draw: () => void,
	) {
		// A hidden element has no size, so coming back counts as a resize.
		this.observer = new ResizeObserver(() => {
			if (this.waiting && el.isShown()) draw();
		});
		this.observer.observe(el);
	}

	/** Whether to draw now. If not, `draw` is called once the element is on screen. */
	ready(): boolean {
		this.waiting = !this.el.isShown();
		if (this.waiting) return false;
		if (this.styled() || this.tries >= STYLE_TRIES) return true;
		this.tries++;
		window.clearTimeout(this.timer);
		this.timer = window.setTimeout(this.draw, STYLE_WAIT_MS);
		return false;
	}

	private styled(): boolean {
		return getComputedStyle(this.el).getPropertyValue("--reps-card") !== "";
	}

	stop(): void {
		window.clearTimeout(this.timer);
		this.observer.disconnect();
	}
}
