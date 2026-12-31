// Press-and-drag selection, used for hours in the time grid, for whole days and for the
// months in the five-year view. A mouse selects as soon as it moves. A finger has to hold
// first, so that swiping still scrolls.

const HOLD_MS = 350;
const MOVE_PX = 8;
const EDGE_PX = 28;
const SCROLL_STEP = 8;

export interface DragSelect {
	/** For something that never scrolls: a finger selects as soon as it moves, and holding still selects too. */
	slides?: boolean;
	/** Scrolls when the pointer is held at its top or bottom edge. */
	scroller?: HTMLElement;
	/** Whether a press here may start a selection. */
	accepts(press: PointerEvent): boolean;
	start(press: PointerEvent): void;
	move(event: PointerEvent): void;
	/**
	 * Only called after `start`. Cancelled by Escape or by the system. Return
	 * false if it was really just a click, to let that click through.
	 */
	end(cancelled: boolean): boolean | void;
}

export function onDragSelect(el: HTMLElement, select: DragSelect): void {
	let active = false;
	let held = false;
	/** Pressed on something that slides, and not let go. */
	let sliding = false;

	el.addEventListener("pointerdown", (press) => {
		held = false;
		if (press.button !== 0 || !press.isPrimary || !select.accepts(press)) return;
		const win = el.win;
		const touch = press.pointerType === "touch";
		const holds = touch && !select.slides;
		let last = press;
		let scrolling: number | undefined;

		const begin = () => {
			// Scrolling or a refresh since the press may have redrawn the view without `el`.
			if (!el.isConnected) return stop();
			active = true;
			held = touch;
			select.start(press);
			select.move(last);
			const { scroller } = select;
			if (scroller) scrolling = win.setInterval(() => scrollAtEdge(scroller), 30);
		};
		const scrollAtEdge = (scroller: HTMLElement) => {
			// Inside its border, which is the room around the hours.
			const top = scroller.getBoundingClientRect().top + scroller.clientTop;
			const bottom = top + scroller.clientHeight;
			const step = last.clientY > bottom - EDGE_PX ? SCROLL_STEP : last.clientY < top + EDGE_PX ? -SCROLL_STEP : 0;
			const before = scroller.scrollTop;
			scroller.scrollTop += step;
			if (scroller.scrollTop !== before) select.move(last);
		};
		const onMove = (event: PointerEvent) => {
			if (event.pointerId !== press.pointerId) return;
			last = event;
			if (!active) {
				if (Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) < MOVE_PX) return;
				if (holds) stop();
				else begin();
				return;
			}
			select.move(event);
		};
		const onUp = (event: PointerEvent) => {
			if (event.pointerId !== press.pointerId) return;
			stop();
			if (!active) return;
			active = false;
			if (select.end(event.type === "pointercancel") !== false) swallowClick(win);
		};
		const onKey = (event: KeyboardEvent) => {
			if (!active || event.key !== "Escape") return;
			event.preventDefault();
			event.stopImmediatePropagation();
			stop();
			active = false;
			select.end(true);
			// The button is still down; its release must not count as a click.
			swallowNextClick(win);
		};
		// A second finger is there to zoom.
		const onSecond = (event: PointerEvent) => {
			if (!select.slides || event.pointerId === press.pointerId) return;
			stop();
			if (!active) return;
			active = false;
			select.end(true);
		};
		const stop = () => {
			sliding = false;
			win.clearTimeout(hold);
			win.clearInterval(scrolling);
			win.removeEventListener("pointerdown", onSecond);
			win.removeEventListener("pointermove", onMove);
			win.removeEventListener("pointerup", onUp);
			win.removeEventListener("pointercancel", onUp);
			win.removeEventListener("keydown", onKey, true);
		};

		const hold = holds || select.slides ? win.setTimeout(begin, HOLD_MS) : undefined;
		sliding = !!select.slides;
		win.addEventListener("pointerdown", onSecond);
		win.addEventListener("pointermove", onMove);
		win.addEventListener("pointerup", onUp);
		win.addEventListener("pointercancel", onUp);
		win.addEventListener("keydown", onKey, true);
	});

	// While a finger selects, the page must not scroll, swipe or open a menu.
	el.addEventListener(
		"touchmove",
		(event) => {
			if (!active && !sliding) return;
			event.preventDefault();
			event.stopPropagation();
		},
		{ passive: false },
	);
	// No click after a hold: it would land on whatever the selection just opened.
	el.addEventListener("touchend", (event) => {
		if (held && event.cancelable) event.preventDefault();
	});
	el.addEventListener("contextmenu", (event) => {
		if (active) event.preventDefault();
	});
}

/** For a drag cancelled while the button is down: letting go must not count as a click. */
export function swallowNextClick(win: Window): void {
	win.addEventListener("pointerup", () => swallowClick(win), { once: true });
}

/** Drops the click the browser sends right after a drag. */
function swallowClick(win: Window): void {
	const swallow = (event: MouseEvent) => {
		event.preventDefault();
		event.stopPropagation();
	};
	win.addEventListener("click", swallow, true);
	win.setTimeout(() => win.removeEventListener("click", swallow, true), 0);
}
