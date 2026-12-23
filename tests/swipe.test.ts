import { describe, expect, it } from "vitest";
import { SwipeSteps } from "../src/view/swipe";

/** Feeds events 16 ms apart; `null` is a pause between swipes. */
function run(events: ([number, number] | number | null)[]): number[] {
	const swipe = new SwipeSteps();
	const steps: number[] = [];
	let time = 1000;
	for (const event of events) {
		time += event === null ? 300 : 16;
		if (event === null) continue;
		const [dx, dy] = typeof event === "number" ? [event, 0] : event;
		const step = swipe.feed(dx, dy, time);
		if (step) steps.push(step);
	}
	return steps;
}

/** A flick: the fingers speed up, lift, and the scrolling coasts to a stop. */
const flick = (direction: 1 | -1, coast = 50) => [
	...[4, 12, 28, 45, 60].map((d) => d * direction),
	...Array.from({ length: coast }, (_, i) => direction * Math.round(60 * 0.92 ** i)),
];

describe("SwipeSteps", () => {
	it("makes one step per flick, however far it coasts", () => {
		expect(run(flick(1))).toEqual([1]);
		expect(run(flick(-1))).toEqual([-1]);
	});

	it("makes one step for a long, slow swipe", () => {
		expect(run(Array.from({ length: 80 }, (_, i) => 6 + (i % 3) * 4))).toEqual([1]);
	});

	it("steps again after a pause", () => {
		expect(run([...flick(1), null, ...flick(1), null, ...flick(-1)])).toEqual([1, 1, -1]);
	});

	it("steps again when swiped while still coasting", () => {
		expect(run([...flick(1, 20), ...flick(1)])).toEqual([1, 1]);
		expect(run([...flick(1, 6), ...flick(-1)])).toEqual([1, -1]);
	});

	it("puts up with uneven events", () => {
		expect(run([10, 40, 5, 60, 0, 70, 20, 65, 0, 50, 30, 45, 10, 30, 12, 20, 4, 9, 2])).toEqual([1]);
	});

	it("ignores up and down scrolling that drifts sideways", () => {
		expect(run(Array.from({ length: 60 }, (_, i): [number, number] => [(i % 5) * 3, 30]))).toEqual([]);
	});

	it("leaves a swipe that began as scrolling alone until the next one", () => {
		const swipe = new SwipeSteps();
		swipe.skip(1000);
		expect([1016, 1032, 1048].map((time) => swipe.feed(60, 0, time))).toEqual([0, 0, 0]);
		expect(swipe.feed(60, 0, 1400)).toBe(1);
	});

	it("knows whether the swipe already made its step", () => {
		const swipe = new SwipeSteps();
		expect(swipe.hasStepped(1000)).toBe(false);
		swipe.feed(60, 0, 1000);
		expect(swipe.hasStepped(1016)).toBe(true);
		expect(swipe.hasStepped(1400)).toBe(false);
	});

	it("ignores a small nudge", () => {
		expect(run([3, 8, 12, 9, 4, null, -3, -9, -6])).toEqual([]);
	});
});
