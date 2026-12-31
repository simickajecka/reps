import { describe, expect, it } from "vitest";
import { barsThatFit, draggedRange, fromMinutes, layoutDay, monthOnLine, namesOut, pulledZoom, restingZoom, snap, toMinutes } from "../src/view/layout";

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

describe("barsThatFit", () => {
	// 20px bars, a 15px "+N" line and 2px between them.
	const fit = (count: number, room: number) => barsThatFit(count, room, 20, 15, 2);

	it("shows every task when there's room", () => {
		expect(fit(3, 64)).toBe(3);
		expect(fit(0, 64)).toBe(0);
	});

	it("leaves space for the count of the rest", () => {
		expect(fit(4, 64)).toBe(2);
		expect(fit(2, 38)).toBe(1);
	});

	it("shows only the count when not even one fits above it", () => {
		expect(fit(2, 30)).toBe(0);
		expect(fit(2, 5)).toBe(0);
	});
});

describe("draggedRange", () => {
	const range = (from: string, to: string) => {
		const { start, end } = draggedRange(toMinutes(from), toMinutes(to));
		return [fromMinutes(start), fromMinutes(end)];
	};

	it("starts on the pressed half hour and snaps the end to 15 minutes", () => {
		expect(range("10:05", "12:02")).toEqual(["10:00", "12:00"]);
		expect(range("10:40", "11:50")).toEqual(["10:30", "11:45"]);
	});

	it("covers at least the pressed half hour", () => {
		expect(range("10:05", "10:08")).toEqual(["10:00", "10:30"]);
	});

	it("uses the given length when the drag goes straight across days", () => {
		expect(draggedRange(605, 620, 60)).toEqual({ start: 600, end: 660 });
		expect(draggedRange(605, 720, 60)).toEqual({ start: 600, end: 720 });
		expect(draggedRange(1430, 1430, 60)).toEqual({ start: 1410, end: 1440 });
	});

	it("works when dragged upwards", () => {
		expect(range("12:10", "09:58")).toEqual(["10:00", "12:30"]);
	});

	it("stays inside the day", () => {
		expect(draggedRange(23 * 60 + 50, 2000)).toEqual({ start: 1410, end: 1440 });
		expect(draggedRange(60, -200)).toEqual({ start: 0, end: 90 });
	});
});

describe("monthOnLine", () => {
	// Five years on a line of 600 pixels: ten for each month.
	const slide = (...ys: number[]) => {
		let month: number | undefined;
		return ys.map((y) => (month = monthOnLine(y, 600, 60, month)));
	};

	it("finds the month under the finger, however fast it goes", () => {
		expect(slide(5, 185, 595)).toEqual([0, 18, 59]);
	});

	it("doesn't flicker when the finger rests between two months", () => {
		expect(slide(185, 189, 191, 189, 192)).toEqual([18, 18, 18, 18, 19]);
	});

	it("stays on the first and last month past the ends", () => {
		expect(slide(-40, 700)).toEqual([0, 59]);
	});
});

describe("zooming the five years", () => {
	it("follows the fingers and gives a little past both ends", () => {
		expect(pulledZoom(3)).toBe(3);
		expect(pulledZoom(0.5)).toBeGreaterThan(0.8);
		expect(pulledZoom(12)).toBeGreaterThan(6);
		expect(pulledZoom(12)).toBeLessThan(7);
	});

	it("never rests where the names of the months are only half out", () => {
		for (let zoom = 0.8; zoom < 7; zoom += 0.1) expect([0, 1]).toContain(namesOut(restingZoom(zoom)));
		expect([1.3, 2, 4, 6.5].map(restingZoom)).toEqual([1, 2.6, 4, 6]);
	});
});
