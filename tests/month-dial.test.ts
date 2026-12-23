import { describe, expect, it } from "vitest";
import { dialSteps, glassHalf, leavesDial, prominence, rubberBand, wheelX } from "../src/view/month-dial";

/** Drags through the given distances and lists the steps along the way. */
function drag(distances: number[]): number[] {
	let steps = 0;
	return distances.map((distance) => (steps = dialSteps(steps, distance, 24)));
}

describe("month dial", () => {
	it("goes one month per step, both ways", () => {
		expect(drag([0, 5, 24, 48, 72])).toEqual([0, 0, 1, 2, 3]);
		expect(drag([-24, -48, -24, 0])).toEqual([-1, -2, -1, 0]);
	});

	it("keeps up with a fast drag", () => {
		expect(drag([240])).toEqual([10]);
	});

	it("doesn't flicker when the finger rests between two months", () => {
		expect(drag([16, 12, 13, 11, 13])).toEqual([1, 1, 1, 1, 1]);
	});

	it("is left by sliding far up or down", () => {
		expect(leavesDial(60)).toBe(false);
		expect(leavesDial(-140)).toBe(true);
	});

	it("is straight at the ends and swells around the chosen month", () => {
		const settled = [{ at: 0, by: 1 }];
		expect(glassHalf(-120, settled)).toBe(glassHalf(180, settled));
		expect(glassHalf(0, settled)).toBeGreaterThan(glassHalf(120, settled) + 20);
		expect(glassHalf(0, [])).toBe(glassHalf(120, settled));
	});

	it("is flatter while the wheel is between two months, and the swelling moves with them", () => {
		const at = (position: number) =>
			[4, 5, 6].map((month) => ({ at: wheelX(month - position), by: prominence(month - position) }));
		expect(glassHalf(0, at(5.5))).toBeLessThan(glassHalf(0, at(5)));
		// Dragged a little to the left: the month and its swelling are left of the middle.
		expect(glassHalf(-40, at(5.2))).toBeGreaterThan(glassHalf(40, at(5.2)));
	});

	it("gives a little past the ends, never a whole month", () => {
		expect(rubberBand(4.3, 11)).toBe(4.3);
		expect(rubberBand(12, 11)).toBeGreaterThan(11);
		expect(rubberBand(40, 11)).toBeLessThan(11.6);
		expect(rubberBand(-40, 11)).toBeGreaterThan(-0.6);
	});
});
