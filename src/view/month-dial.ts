// The month selector that opens while a finger or the mouse is held down.

/** How far to slide for one month. Most of two years fit the width of a phone. */
const STEP_PX = 22;
/** How much of a step it takes. More than half, so that resting between two months doesn't flicker. */
const STEP_AT = 0.65;
/** Sliding this far up or down means none of them. */
const CANCEL_PX = 110;
/** Keep in step with --reps-dial-month in styles.css. */
const MONTH_WIDTH = 108;
const FINGER_ROOM = 44;

/** Turns the distance slid so far into whole steps, given the steps before. */
export function dialSteps(before: number, distance: number): number {
	const exact = distance / STEP_PX;
	return Math.abs(exact - before) < STEP_AT ? before : Math.round(exact);
}

export function leavesDial(distance: number): boolean {
	return Math.abs(distance) > CANCEL_PX;
}

export interface DialMonth {
	numeral: string;
	title: string;
	note: string;
}

export class MonthDial {
	private readonly el: HTMLElement;
	private readonly title: HTMLElement;
	private readonly note: HTMLElement;
	private readonly row: HTMLElement;

	constructor(
		parent: HTMLElement,
		private readonly months: DialMonth[],
		start: number,
		pressedY: number,
	) {
		this.el = parent.createDiv("reps-dial");
		this.title = this.el.createDiv("reps-dial-title");
		this.note = this.el.createDiv("reps-dial-note");
		this.row = this.el.createDiv("reps-dial-window").createDiv("reps-dial-row");
		for (const { numeral } of months) this.row.createDiv({ cls: "reps-dial-month", text: numeral });

		this.show(start, false);

		// Above the finger, or below it when there's no room.
		const y = pressedY - parent.getBoundingClientRect().top;
		const above = y - FINGER_ROOM - this.el.offsetHeight;
		this.el.style.top = `${above >= 8 ? above : y + FINGER_ROOM}px`;
	}

	show(index: number, leaving: boolean): void {
		const month = this.months[index];
		this.title.setText(month.title);
		this.note.setText(leaving ? "Let go to cancel" : month.note);
		this.el.toggleClass("is-leaving", leaving);
		this.row.style.transform = `translateX(${-(index + 0.5) * MONTH_WIDTH}px)`;
		this.row.querySelector(".is-picked")?.removeClass("is-picked");
		this.row.children[index].addClass("is-picked");
	}

	remove(): void {
		this.el.remove();
	}
}
