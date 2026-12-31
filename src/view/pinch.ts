// Two fingers that zoom. On a trackpad the same gesture comes as a wheel with Ctrl held.

/** A trackpad says nothing at the end of a pinch, so a pause ends it. */
const PAUSE_MS = 160;
const WHEEL_SPEED = 0.01;

export interface Pinch {
	/** `y` is the middle between the fingers. */
	start(y: number): void;
	/** `scale` is how much further apart the fingers are than at the start. */
	move(scale: number, y: number): void;
	end(): void;
}

export function onPinch(el: HTMLElement, pinch: Pinch): void {
	let apart = 0;
	el.addEventListener(
		"touchstart",
		({ touches }) => {
			if (apart || touches.length !== 2) return;
			apart = Math.max(1, distance(touches));
			pinch.start(middle(touches));
		},
		{ passive: true },
	);
	el.addEventListener(
		"touchmove",
		(event) => {
			if (!apart || event.touches.length < 2) return;
			if (event.cancelable) event.preventDefault();
			event.stopPropagation();
			pinch.move(distance(event.touches) / apart, middle(event.touches));
		},
		{ passive: false },
	);
	const lift = ({ touches }: TouchEvent) => {
		if (!apart || touches.length > 1) return;
		apart = 0;
		pinch.end();
	};
	el.addEventListener("touchend", lift);
	el.addEventListener("touchcancel", lift);

	let scale = 0;
	let pause = 0;
	el.addEventListener(
		"wheel",
		(event) => {
			if (!event.ctrlKey) return;
			event.preventDefault();
			event.stopPropagation();
			if (!scale) {
				scale = 1;
				pinch.start(event.clientY);
			}
			scale *= Math.exp(-event.deltaY * WHEEL_SPEED);
			pinch.move(scale, event.clientY);
			el.win.clearTimeout(pause);
			pause = el.win.setTimeout(() => {
				scale = 0;
				pinch.end();
			}, PAUSE_MS);
		},
		{ passive: false },
	);
}

function distance(touches: TouchList): number {
	const [a, b] = [touches[0], touches[1]];
	return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

function middle(touches: TouchList): number {
	return (touches[0].clientY + touches[1].clientY) / 2;
}
