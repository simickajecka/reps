import { describe, expect, it } from "vitest";
import { dialSteps, leavesDial } from "../src/view/month-dial";

/** Slides through the given distances and lists the steps along the way. */
function slide(distances: number[]): number[] {
	let steps = 0;
	return distances.map((distance) => (steps = dialSteps(steps, distance)));
}

describe("month dial", () => {
	it("goes one month per step, both ways", () => {
		expect(slide([0, 5, 24, 48, 72])).toEqual([0, 0, 1, 2, 3]);
		expect(slide([-24, -48, -24, 0])).toEqual([-1, -2, -1, 0]);
	});

	it("keeps up with a fast slide", () => {
		expect(slide([240])).toEqual([10]);
	});

	it("doesn't flicker when the finger rests between two months", () => {
		expect(slide([16, 12, 13, 11, 13])).toEqual([1, 1, 1, 1, 1]);
	});

	it("is left by sliding far up or down", () => {
		expect(leavesDial(60)).toBe(false);
		expect(leavesDial(-140)).toBe(true);
	});
});
