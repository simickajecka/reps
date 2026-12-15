import { describe, expect, it } from "vitest";
import { addDays, daysInView, monthGrid, startOfWeek, stepAnchor } from "../src/dates";

describe("dates", () => {
	it("adds days across month and year ends", () => {
		expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
		expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
	});

	it("finds the start of the week", () => {
		// 2026-12-15 is a Tuesday.
		expect(startOfWeek("2026-12-15", 1)).toBe("2026-12-14");
		expect(startOfWeek("2026-12-15", 0)).toBe("2026-12-13");
		expect(startOfWeek("2026-12-14", 1)).toBe("2026-12-14");
	});

	it("lists the days in each view", () => {
		expect(daysInView("day", "2026-12-15", 1)).toEqual(["2026-12-15"]);
		expect(daysInView("3day", "2026-12-15", 1)).toEqual(["2026-12-15", "2026-12-16", "2026-12-17"]);
		const week = daysInView("week", "2026-12-15", 1);
		expect(week).toHaveLength(7);
		expect(week[0]).toBe("2026-12-14");
		expect(week[6]).toBe("2026-12-20");
	});

	it("builds a month grid of whole weeks", () => {
		const grid = monthGrid("2026-12-15", 1);
		expect(grid.length % 7).toBe(0);
		expect(grid[0]).toBe("2026-11-30");
		expect(grid).toContain("2026-12-31");
		expect(grid[grid.length - 1]).toBe("2027-01-03");
	});

	it("steps the anchor by the size of the view", () => {
		expect(stepAnchor("day", "2026-12-15", 1)).toBe("2026-12-16");
		expect(stepAnchor("3day", "2026-12-15", -1)).toBe("2026-12-12");
		expect(stepAnchor("week", "2026-12-15", 1)).toBe("2026-12-22");
		expect(stepAnchor("month", "2026-12-15", 1)).toBe("2027-01-01");
		expect(stepAnchor("month", "2026-01-31", -1)).toBe("2025-12-01");
	});
});
