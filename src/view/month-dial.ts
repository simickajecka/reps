// The month chooser that opens while a year is held: a picker wheel lying on its
// side, which turns with the finger.

/** How much of a step it takes. More than half, so that resting between two months doesn't flicker. */
const STEP_AT = 0.65;
/** Sliding this far up or down means none of them. */
const CANCEL_PX = 110;
/** The wheel: its radius in pixels, and the degrees between two months. */
const RADIUS = 175;
const ANGLE = 28;

/** Turns the distance dragged so far into whole steps, given the steps before. */
export function dialSteps(before: number, distance: number, step: number): number {
	const exact = distance / step;
	return Math.abs(exact - before) < STEP_AT ? before : Math.round(exact);
}

export function leavesDial(distance: number): boolean {
	return Math.abs(distance) > CANCEL_PX;
}

/** Lets the wheel go a little past its first and last month, against growing resistance. */
export function rubberBand(position: number, last: number): number {
	const give = (past: number) => 0.6 * (1 - 1 / (past * 0.55 + 1));
	if (position < 0) return -give(-position);
	return position > last ? last + give(position - last) : position;
}

export class MonthDial {
	private readonly el: HTMLElement;
	private readonly months: HTMLElement[];

	/** Opens in the middle of `area`. */
	constructor(parent: HTMLElement, area: HTMLElement, numerals: string[]) {
		this.el = parent.createDiv("reps-dial");
		this.el.createDiv("reps-dial-pick");
		const wheel = this.el.createDiv("reps-dial-window").createDiv("reps-dial-wheel");
		wheel.style.transform = `translateZ(${-RADIUS}px)`;
		this.months = numerals.map((text) => wheel.createDiv({ cls: "reps-dial-month", text }));

		const { top, height } = area.getBoundingClientRect();
		this.el.style.top = `${top + height / 2 - parent.getBoundingClientRect().top}px`;
	}

	/** Turns the wheel to a position between months, like 5.4. */
	turn(position: number, picked: number, leaving: boolean): void {
		this.el.toggleClass("is-leaving", leaving);
		this.months.forEach((month, i) => {
			const away = i - position;
			const angle = away * ANGLE;
			const facing = Math.cos((angle * Math.PI) / 180);
			const scale = 1 + 0.35 * Math.max(0, 1 - Math.abs(away));
			month.style.visibility = Math.abs(angle) < 85 ? "visible" : "hidden";
			month.style.opacity = String(Math.max(0, facing));
			month.style.transform = `rotateY(${angle}deg) translateZ(${RADIUS}px) scale(${scale})`;
			month.toggleClass("is-picked", i === picked);
		});
	}

	covers(el: HTMLElement): boolean {
		const a = this.el.getBoundingClientRect();
		const b = el.getBoundingClientRect();
		return a.top < b.bottom && a.bottom > b.top;
	}

	remove(): void {
		this.el.remove();
	}
}
