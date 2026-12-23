import { describe, expect, it } from "vitest";
import { HORIZON, across, dialSteps, leavesDial, prominence, rubberBand, shrink } from "../src/view/month-dial";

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

	it("is biggest right in front and gets smaller where the wheel turns away", () => {
		expect(shrink(0)).toBe(1);
		expect(shrink(0.4)).toBeLessThan(1);
		expect(shrink(HORIZON)).toBeLessThan(shrink(0.4));
		expect(shrink(-0.4)).toBe(shrink(0.4));
	});

	it("is widest where it turns out of sight", () => {
		expect(across(0)).toBe(0);
		expect(across(HORIZON)).toBeGreaterThan(across(HORIZON - 0.05));
		expect(across(HORIZON)).toBeGreaterThan(across(HORIZON + 0.05));
	});

	it("makes only the month in the middle stand out", () => {
		expect([0, 0.5, 1, 2].map(prominence)).toEqual([1, 0.5, 0, 0]);
	});

	it("gives a little past the ends, never a whole month", () => {
		expect(rubberBand(4.3, 11)).toBe(4.3);
		expect(rubberBand(12, 11)).toBeGreaterThan(11);
		expect(rubberBand(40, 11)).toBeLessThan(11.6);
		expect(rubberBand(-40, 11)).toBeGreaterThan(-0.6);
	});
});
