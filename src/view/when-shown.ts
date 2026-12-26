/**
 * Obsidian hides a tab while another one is in front of it, and nothing in it
 * can be scrolled or measured then. A view drawn there would come back scrolled
 * to the top, so it waits until it's on screen again.
 */
export class WhenShown {
	private waiting = false;
	private readonly observer: ResizeObserver;

	constructor(
		private readonly el: HTMLElement,
		draw: () => void,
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
		return !this.waiting;
	}

	stop(): void {
		this.observer.disconnect();
	}
}
