// The month chooser that opens while a year is held: a picker wheel lying on its
// side, which turns with the finger, under glass that swells around the choice.

const SVG_NS = "http://www.w3.org/2000/svg";

/** How much of a step it takes. More than half, so that resting between two months doesn't flicker. */
const STEP_AT = 0.65;
/** Sliding this far up or down means none of them. */
const CANCEL_PX = 110;

/** The wheel: its radius and the distance it's seen from in pixels, and the degrees between two months. */
const RADIUS = 175;
const VIEWED_FROM = 700;
const ANGLE = 28;
/** How much bigger the month in the middle is. */
const GROWTH = 0.6;

/** The glass: half its height where it's straight, how far it swells, and how wide on each side. */
const HALF = 31;
const SWELL = 24;
const REACH = 88;
const CORNER = 22;

/** It opens straight, then pops up. */
const POP_AFTER_MS = 90;
const POP_MS = 420;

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

/** How much a month stands out: 1 in the middle, 0 from one month away. */
export function prominence(away: number): number {
	const near = Math.max(0, 1 - Math.abs(away));
	return near * near * (3 - 2 * near);
}

/** Where on the glass a month appears, in pixels from the middle. */
export function wheelX(away: number): number {
	const angle = (away * ANGLE * Math.PI) / 180;
	return (RADIUS * Math.sin(angle)) / (1 + (RADIUS * (1 - Math.cos(angle))) / VIEWED_FROM);
}

export interface Swelling {
	/** Pixels from the middle. */
	at: number;
	/** 1 for all of it. */
	by: number;
}

/** Half the height of the glass at `x` pixels from its middle. */
export function glassHalf(x: number, swellings: Swelling[]): number {
	return swellings.reduce((half, { at, by }) => {
		const near = Math.min(1, Math.abs(x - at) / REACH);
		return half + SWELL * by * 0.5 * (1 + Math.cos(Math.PI * near));
	}, HALF);
}

/** The outline of the glass: straight, with round corners, and swollen around the months that stand out. */
function glassPath(width: number, middle: number, swellings: Swelling[]): string {
	const top: string[] = [];
	const bottom: string[] = [];
	const from = CORNER;
	const to = width - CORNER;
	const pieces = Math.round((to - from) / 4);
	for (let i = 0; i <= pieces; i++) {
		const x = from + ((to - from) * i) / pieces;
		const half = glassHalf(x - width / 2, swellings);
		top.push(`${x.toFixed(1)} ${(middle - half).toFixed(2)}`);
		bottom.unshift(`${x.toFixed(1)} ${(middle + half).toFixed(2)}`);
	}
	const corner = `A${CORNER} ${CORNER} 0 0 1`;
	const [high, low] = [middle - HALF + CORNER, middle + HALF - CORNER];
	return (
		`M${top.join("L")}${corner} ${width} ${high}V${low}${corner} ${bottom[0]}` +
		`L${bottom.slice(1).join("L")}${corner} 0 ${low}V${high}${corner} ${top[0]}Z`
	);
}

/** Overshoots once and settles at 1. */
function spring(t: number): number {
	return t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(2.4 * Math.PI * t);
}

export class MonthDial {
	private readonly el: HTMLElement;
	private readonly shadow: HTMLElement;
	private readonly glass: HTMLElement;
	private readonly outlines: SVGPathElement[];
	private readonly months: HTMLElement[];
	private readonly width: number;
	private readonly middle: number;
	private position = 0;
	private picked = 0;
	/** From 0, straight, to 1, popped up. */
	private popped = 0;
	private frame = 0;

	/** Opens in the middle of `area`. */
	constructor(parent: HTMLElement, area: HTMLElement, numerals: string[]) {
		this.el = parent.createDiv("reps-dial");
		// The shadow and the edge lie outside the glass, so that they don't show through it.
		this.shadow = this.el.createDiv("reps-dial-shadow");
		this.glass = this.el.createDiv("reps-dial-glass");
		this.outlines = [
			outline(this.shadow, "reps-dial-cast"),
			outline(this.shadow, "reps-dial-edge"),
			outline(this.glass, "reps-dial-light"),
		];

		const view = this.el.createDiv("reps-dial-window");
		view.style.perspective = `${VIEWED_FROM}px`;
		const wheel = view.createDiv("reps-dial-wheel");
		wheel.style.transform = `translateZ(${-RADIUS}px)`;
		this.months = numerals.map((text) => wheel.createDiv({ cls: "reps-dial-month", text }));

		const { top, height } = area.getBoundingClientRect();
		this.el.style.top = `${top + height / 2 - parent.getBoundingClientRect().top}px`;
		this.width = this.el.clientWidth;
		this.middle = this.el.clientHeight / 2;
		this.pop();
	}

	/** Turns the wheel to a position between months, like 5.4. */
	turn(position: number, picked: number, leaving: boolean): void {
		this.el.toggleClass("is-leaving", leaving);
		this.position = position;
		this.picked = picked;
		this.draw();
	}

	/** Whether the digits in `el` are behind the glass. There's some air above and below them. */
	covers(el: HTMLElement): boolean {
		const glass = this.el.getBoundingClientRect();
		const { top, height } = el.getBoundingClientRect();
		const apart = Math.abs(top + height / 2 - (glass.top + glass.height / 2));
		return apart < HALF + SWELL + height * 0.36;
	}

	remove(): void {
		this.el.win.cancelAnimationFrame(this.frame);
		this.el.remove();
	}

	private pop(): void {
		const win = this.el.win;
		if (win.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			this.popped = 1;
			return;
		}
		const from = win.performance.now() + POP_AFTER_MS;
		const step = () => {
			const t = (win.performance.now() - from) / POP_MS;
			this.popped = t <= 0 ? 0 : spring(t);
			this.draw();
			if (t < 1) this.frame = win.requestAnimationFrame(step);
		};
		this.frame = win.requestAnimationFrame(step);
	}

	private draw(): void {
		const swellings: Swelling[] = [];
		this.months.forEach((month, i) => {
			const away = i - this.position;
			const angle = away * ANGLE;
			const by = prominence(away) * this.popped;
			if (by) swellings.push({ at: wheelX(away), by });
			month.style.visibility = Math.abs(angle) < 85 ? "visible" : "hidden";
			month.style.opacity = String(Math.max(0, Math.cos((angle * Math.PI) / 180)));
			month.style.transform = `rotateY(${angle}deg) translateZ(${RADIUS}px) scale(${1 + GROWTH * by})`;
			month.toggleClass("is-picked", i === this.picked);
		});

		const path = glassPath(this.width, this.middle, swellings);
		for (const el of this.outlines) el.setAttribute("d", path);
		clip(this.glass, `path("${path}")`);
		clip(this.shadow, `path(evenodd, "M-90 -90H${this.width + 90}V${this.middle * 2 + 90}H-90Z${path}")`);
	}
}

function outline(parent: HTMLElement, cls: string): SVGPathElement {
	const svg = document.createElementNS(SVG_NS, "svg");
	svg.setAttribute("class", cls);
	const path = document.createElementNS(SVG_NS, "path");
	svg.appendChild(path);
	parent.appendChild(svg);
	return path;
}

function clip(el: HTMLElement, path: string): void {
	el.style.setProperty("-webkit-clip-path", path);
	el.style.setProperty("clip-path", path);
}
