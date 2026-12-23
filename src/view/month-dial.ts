// The month chooser that opens while a year is held. It looks like a glass tire
// seen from above: it turns in place with the finger, and the months on it roll
// by. The part right in front is the closest, so the biggest.

import { handwriting } from "./marker";

const SVG_NS = "http://www.w3.org/2000/svg";

/** How much of a step it takes. More than half, so that resting between two months doesn't flicker. */
const STEP_AT = 0.65;
/** Sliding this far up or down means none of them. */
const CANCEL_PX = 110;

/** How far the wheel is seen from, in radii. Closer makes the middle stand out more. */
const VIEWED_FROM = 1.65;
/** The angle between two months. */
const ANGLE = (22 * Math.PI) / 180;
/** Where the wheel turns out of sight. */
export const HORIZON = Math.acos(1 / (1 + VIEWED_FROM));
/** Half the width of the tire, in pixels. */
const HALF = 58;
const CORNER = 12;
/** Where light is reflected inside the rim: at this part of the width, and this far around. */
const GLEAM = 0.84;
const GLEAM_FROM = HORIZON * 0.12;
const GLEAM_TO = HORIZON * 0.66;
/** How much bigger the chosen month is. */
const GROWTH = 0.4;

/** It opens as a flat strip, then pops up round. */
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

/** How big a point on the wheel looks, 1 right in front. */
export function shrink(angle: number): number {
	return VIEWED_FROM / (VIEWED_FROM + 1 - Math.cos(angle));
}

/** How far from the middle it looks, in radii. */
export function across(angle: number): number {
	return Math.sin(angle) * shrink(angle);
}

/** Turns points on the tire into points on the screen. */
class Tire {
	readonly radius: number;

	constructor(
		private readonly width: number,
		private readonly middle: number,
		/** From 0, a flat strip, to 1, round. */
		private readonly round: number,
	) {
		this.radius = width / 2 / across(HORIZON);
	}

	/** Against the size it has when round. */
	scale(angle: number): number {
		return this.round + ((1 - this.round) * shrink(HORIZON)) / shrink(angle);
	}

	/** `side` goes from -1 at the top edge of the tire to 1 at the bottom. */
	point(angle: number, side: number): string {
		const x = this.width / 2 + this.radius * across(angle);
		const y = this.middle + side * HALF * shrink(angle) * this.scale(angle);
		return `${x.toFixed(1)} ${y.toFixed(2)}`;
	}

	/** A line around the tire. */
	around(side: number, from: number, to: number): string {
		const pieces = 40;
		const points = Array.from({ length: pieces + 1 }, (_, i) => this.point(from + ((to - from) * i) / pieces, side));
		return points.join("L");
	}

	/** Everything in sight: two curved edges, and straight sides where it turns away. */
	outline(): string {
		const { width, middle } = this;
		const half = HALF * shrink(HORIZON) * this.scale(HORIZON);
		const edge = angleAt(across(HORIZON) - CORNER / this.radius);
		const [high, low] = [(middle - half).toFixed(2), (middle + half).toFixed(2)];
		const [below, above] = [(middle - half + CORNER).toFixed(2), (middle + half - CORNER).toFixed(2)];
		return (
			`M${this.around(-1, -edge, edge)}Q${width} ${high} ${width} ${below}V${above}` +
			`Q${width} ${low} ${this.around(1, edge, -edge)}Q0 ${low} 0 ${above}V${below}Q0 ${high} ${this.point(-edge, -1)}Z`
		);
	}

	/** Light from the top left, reflected there and in the opposite corner. */
	gleams(): string {
		return `M${this.around(-GLEAM, -GLEAM_TO, -GLEAM_FROM)}M${this.around(GLEAM, GLEAM_FROM, GLEAM_TO)}`;
	}
}

/** The angle that looks `distance` radii from the middle. */
function angleAt(distance: number): number {
	let [low, high] = [0, HORIZON];
	for (let i = 0; i < 20; i++) {
		const angle = (low + high) / 2;
		if (across(angle) < distance) low = angle;
		else high = angle;
	}
	return low;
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
	private readonly gleams: SVGPathElement;
	private readonly wheel: HTMLElement;
	private readonly months: HTMLElement[];
	private readonly width: number;
	private readonly middle: number;
	private position = 0;
	private picked = 0;
	/** From 0, a flat strip, to 1, round. */
	private round = 0;
	private frame = 0;
	private shape = "";

	/** Opens in the middle of `area`. */
	constructor(parent: HTMLElement, area: HTMLElement, numerals: string[]) {
		this.el = parent.createDiv("reps-dial");
		// The shadow and the edge lie outside the glass, so that they don't show through it.
		this.shadow = this.el.createDiv("reps-dial-shadow");
		this.glass = this.el.createDiv("reps-dial-glass");
		this.outlines = [
			outline(this.shadow, "reps-dial-cast"),
			outline(this.shadow, "reps-dial-edge"),
			outline(this.glass, "reps-dial-rim"),
		];
		this.gleams = outline(this.glass, "reps-dial-gleams");

		this.wheel = this.el.createDiv("reps-dial-window").createDiv("reps-dial-wheel");
		this.months = numerals.map((numeral) => {
			const month = this.wheel.createDiv("reps-dial-month");
			month.appendChild(handwriting(numeral));
			return month;
		});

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

	remove(): void {
		this.el.win.cancelAnimationFrame(this.frame);
		this.el.remove();
	}

	private pop(): void {
		const win = this.el.win;
		if (win.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			this.round = 1;
			return;
		}
		const from = win.performance.now() + POP_AFTER_MS;
		const step = () => {
			const t = (win.performance.now() - from) / POP_MS;
			this.round = t <= 0 ? 0 : spring(t);
			this.draw();
			if (t < 1) this.frame = win.requestAnimationFrame(step);
		};
		this.frame = win.requestAnimationFrame(step);
	}

	private draw(): void {
		const tire = new Tire(this.width, this.middle, this.round);
		const { radius } = tire;
		this.wheel.style.transform = `perspective(${VIEWED_FROM * radius}px) translateZ(${-radius}px)`;
		this.months.forEach((month, i) => {
			const away = i - this.position;
			const angle = away * ANGLE;
			const inSight = Math.abs(angle) < HORIZON;
			month.style.visibility = inSight ? "visible" : "hidden";
			month.toggleClass("is-picked", i === this.picked);
			if (!inSight) return;
			const depth = 1 - Math.cos(angle);
			const scale = tire.scale(angle) * (1 + GROWTH * prominence(away) * this.round);
			month.style.transform = `rotateY(${angle}rad) translateZ(${radius}px) scale(${scale})`;
			// Only what's close is sharp.
			month.style.opacity = String(1 - 0.9 * (depth / (1 - Math.cos(HORIZON))));
			month.style.filter = depth > 0.1 ? `blur(${(depth * 2).toFixed(2)}px)` : "";
		});

		// Only the months move once it's round.
		const path = tire.outline();
		if (path === this.shape) return;
		this.shape = path;
		for (const el of this.outlines) el.setAttribute("d", path);
		this.gleams.setAttribute("d", tire.gleams());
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
