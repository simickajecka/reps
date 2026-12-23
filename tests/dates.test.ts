import { describe, expect, it } from "vitest";
import { addDays, dateSpan, daysInView, daysLabel, monthGrid, shiftDays, startOfWeek, stepAnchor } from "../src/dates";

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
		expect(daysInView("day", { anchor: "2026-12-15" }, 1)).toEqual(["2026-12-15"]);
		expect(daysInView("3day", { anchor: "2026-12-15" }, 1)).toEqual(["2026-12-15", "2026-12-16", "2026-12-17"]);
		const week = daysInView("week", { anchor: "2026-12-15" }, 1);
		expect(week).toHaveLength(7);
		expect(week[0]).toBe("2026-12-14");
		expect(week[6]).toBe("2026-12-20");
	});

	it("lists every day of the year", () => {
		const year = daysInView("year", { anchor: "2028-05-10" }, 1);
		expect(year).toHaveLength(366);
		expect(year[0]).toBe("2028-01-01");
		expect(year[365]).toBe("2028-12-31");
		const five = daysInView("5year", { anchor: "2026-12-23" }, 1);
		expect(five[0]).toBe("2026-01-01");
		expect(five[five.length - 1]).toBe("2030-12-31");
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
		expect(stepAnchor("year", "2026-12-15", 1)).toBe("2027-01-01");
		expect(stepAnchor("year", "2028-02-29", -1)).toBe("2027-01-01");
		expect(stepAnchor("5year", "2026-12-15", 1)).toBe("2031-01-01");
	});
});

describe("dateSpan", () => {
	it("lists the days between two dates in order, whichever comes first", () => {
		const days = ["2026-12-30", "2026-12-31", "2027-01-01"];
		expect(dateSpan("2026-12-30", "2027-01-01")).toEqual(days);
		expect(dateSpan("2027-01-01", "2026-12-30")).toEqual(days);
		expect(dateSpan("2026-12-30", "2026-12-30")).toEqual(["2026-12-30"]);
	});
});

describe("daysLabel", () => {
	it("shows a range for days in a row and a count otherwise", () => {
		expect(daysLabel(["2030-01-05", "2030-01-06", "2030-01-07"])).toMatch(/5.* – .*7.*\(3 days\)/);
		expect(daysLabel(["2030-01-05", "2030-01-07"])).toBe("2 days");
	});
});

describe("shiftDays", () => {
	// 2026-12-23 is a Wednesday; the week starts on Monday the 21st.
	const start = { anchor: "2026-12-23" };

	it("moves day and 3 days by one", () => {
		expect(shiftDays("day", start, 1, 1)).toEqual({ anchor: "2026-12-24" });
		expect(daysInView("3day", shiftDays("3day", start, 1, -1), 1)).toEqual(["2026-12-22", "2026-12-23", "2026-12-24"]);
	});

	it("moves the week by one and keeps the anchor while it's in view", () => {
		const next = shiftDays("week", start, 1, 1);
		expect(next).toEqual({ anchor: "2026-12-23", weekFrom: "2026-12-22" });
		expect(daysInView("week", next, 1)).toEqual(dateSpan("2026-12-22", "2026-12-28"));
		expect(shiftDays("week", next, 1, -1)).toEqual({ anchor: "2026-12-23", weekFrom: undefined });
	});

	it("takes the anchor along when it would leave the view", () => {
		let place: ReturnType<typeof shiftDays> = start;
		for (let i = 0; i < 7; i++) place = shiftDays("week", place, 1, 1);
		expect(place).toEqual({ anchor: "2026-12-28", weekFrom: undefined });
		expect(shiftDays("week", { anchor: "2026-12-27" }, 1, -1)).toEqual({ anchor: "2026-12-26", weekFrom: "2026-12-20" });
	});
});
