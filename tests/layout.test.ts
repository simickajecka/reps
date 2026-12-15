import { describe, expect, it } from "vitest";
import { fromMinutes, layoutDay, snap, toMinutes } from "../src/view/layout";

const lanes = (items: ReturnType<typeof layoutDay>) =>
	Object.fromEntries(items.map((i) => [i.id, [i.lane, i.lanes]]));

describe("layoutDay", () => {
	it("gives separate tasks the full width", () => {
		const placed = layoutDay([
			{ id: "a", start: 540, end: 600 },
			{ id: "b", start: 600, end: 660 },
		]);
		expect(lanes(placed)).toEqual({ a: [0, 1], b: [0, 1] });
	});

	it("splits overlapping tasks into lanes", () => {
		const placed = layoutDay([
			{ id: "a", start: 540, end: 720 },
			{ id: "b", start: 600, end: 660 },
			{ id: "c", start: 660, end: 780 },
		]);
		// b and c both overlap a, but not each other, so they share lane 1.
		expect(lanes(placed)).toEqual({ a: [0, 2], b: [1, 2], c: [1, 2] });
	});

	it("uses three lanes when three overlap at once", () => {
		const placed = layoutDay([
			{ id: "a", start: 540, end: 660 },
			{ id: "b", start: 560, end: 660 },
			{ id: "c", start: 580, end: 600 },
			{ id: "d", start: 700, end: 760 },
		]);
		expect(lanes(placed)).toEqual({ a: [0, 3], b: [1, 3], c: [2, 3], d: [0, 1] });
	});
});

describe("time helpers", () => {
	it("converts and snaps", () => {
		expect(toMinutes("09:30")).toBe(570);
		expect(fromMinutes(570)).toBe("09:30");
		expect(fromMinutes(-20)).toBe("00:00");
		expect(fromMinutes(24 * 60 + 5)).toBe("23:59");
		expect(snap(577, 15)).toBe(570);
		expect(snap(583, 15)).toBe(585);
	});
});
