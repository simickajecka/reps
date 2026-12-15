import { describe, expect, it } from "vitest";
import { formatCheckin, habitNote, parseCheckins, readHabit, setCheckin } from "../src/habits/note";
import {
	type Checkin,
	type HabitRules,
	dayState,
	describeRepeat,
	formatRepeat,
	isDue,
	monthStats,
	parseRepeat,
	streaks,
	totalDone,
} from "../src/habits/schedule";

// 2026-12-15 is a Tuesday.
const TODAY = "2026-12-15";

function done(...dates: string[]): Map<string, Checkin> {
	return new Map(dates.map((date) => [date, { date, done: true }]));
}

describe("repeat", () => {
	it.each([
		[undefined, { kind: "daily" }],
		["every day", { kind: "daily" }],
		["Daily", { kind: "daily" }],
		["mon, wed, fri", { kind: "days", days: [1, 3, 5] }],
		["Monday Wednesday and Friday", { kind: "days", days: [1, 3, 5] }],
		[["fri", "mon"], { kind: "days", days: [1, 5] }],
		["weekdays", { kind: "days", days: [1, 2, 3, 4, 5] }],
		["3 per week", { kind: "weekly", times: 3 }],
		["3x week", { kind: "weekly", times: 3 }],
		["2 times a week", { kind: "weekly", times: 2 }],
		["4/week", { kind: "weekly", times: 4 }],
		["7 per week", { kind: "daily" }],
		["every 2 days", { kind: "interval", every: 2 }],
		["every other day", { kind: "interval", every: 2 }],
		["every 1 day", { kind: "daily" }],
		["whenever", { kind: "daily" }],
	])("%s", (input, expected) => {
		expect(parseRepeat(input)).toEqual(expected);
	});

	it("writes back what it reads", () => {
		for (const text of ["every day", "mon, wed, fri", "3 per week", "every 3 days"]) {
			expect(formatRepeat(parseRepeat(text))).toBe(text);
		}
	});

	it("describes repeats for people", () => {
		expect(describeRepeat(parseRepeat("mon, wed, fri"))).toBe("Mon, Wed, Fri");
		expect(describeRepeat(parseRepeat("weekdays"))).toBe("Weekdays");
		expect(describeRepeat(parseRepeat("1 per week"))).toBe("Once a week");
		expect(describeRepeat(parseRepeat("3 per week"))).toBe("3 times a week");
	});
});

describe("due days", () => {
	it("follows weekdays and intervals", () => {
		const days: HabitRules = { repeat: parseRepeat("mon, wed, fri"), goal: 1 };
		expect(isDue(days, "2026-12-14")).toBe(true);
		expect(isDue(days, TODAY)).toBe(false);

		const interval: HabitRules = { repeat: parseRepeat("every 3 days"), goal: 1, anchor: "2026-12-10" };
		expect(isDue(interval, "2026-12-13")).toBe(true);
		expect(isDue(interval, "2026-12-14")).toBe(false);
		expect(isDue(interval, "2026-12-07")).toBe(false);
	});

	it("keeps weekly habits due until the week's count is reached", () => {
		const rules: HabitRules = { repeat: parseRepeat("2 per week"), goal: 1 };
		expect(dayState(rules, done("2026-12-14"), TODAY, 1)).toMatchObject({ due: true, weekDone: 1 });
		const twice = done("2026-12-14", "2026-12-15");
		expect(dayState(rules, twice, TODAY, 1)).toMatchObject({ due: true, complete: true, weekDone: 2 });
		expect(dayState(rules, twice, "2026-12-16", 1)).toMatchObject({ due: false, weekDone: 2 });
	});

	it("counts amounts toward a goal", () => {
		const rules: HabitRules = { repeat: parseRepeat("every day"), goal: 8 };
		const checkins = new Map<string, Checkin>([[TODAY, { date: TODAY, done: false, amount: 5 }]]);
		expect(dayState(rules, checkins, TODAY, 1)).toMatchObject({ value: 5, goal: 8, complete: false });
		checkins.set(TODAY, { date: TODAY, done: true });
		expect(dayState(rules, checkins, TODAY, 1)).toMatchObject({ value: 8, complete: true });
	});
});

describe("streaks", () => {
	const daily: HabitRules = { repeat: parseRepeat("every day"), goal: 1 };

	it("counts days in a row, and today doesn't break it before it's done", () => {
		const checkins = done("2026-12-10", "2026-12-12", "2026-12-13", "2026-12-14");
		expect(streaks(daily, checkins, TODAY, 1)).toEqual({ current: 3, best: 3, unit: "day" });
		checkins.set(TODAY, { date: TODAY, done: true });
		expect(streaks(daily, checkins, TODAY, 1).current).toBe(4);
	});

	it("breaks on a missed day and remembers the best run", () => {
		const checkins = done("2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-14");
		expect(streaks(daily, checkins, TODAY, 1)).toEqual({ current: 1, best: 4, unit: "day" });
		expect(streaks(daily, done("2026-12-12"), TODAY, 1).current).toBe(0);
	});

	it("skips days the habit isn't due", () => {
		const rules: HabitRules = { repeat: parseRepeat("mon, wed, fri"), goal: 1 };
		// Fri 11, Mon 14; Tue 15 isn't due.
		expect(streaks(rules, done("2026-12-09", "2026-12-11", "2026-12-14"), TODAY, 1).current).toBe(3);
	});

	it("counts weeks for weekly habits", () => {
		const rules: HabitRules = { repeat: parseRepeat("2 per week"), goal: 1 };
		const checkins = done("2026-11-30", "2026-12-02", "2026-12-07", "2026-12-11", "2026-12-14");
		expect(streaks(rules, checkins, TODAY, 1)).toEqual({ current: 2, best: 2, unit: "week" });
	});

	it("is zero with no check-ins", () => {
		expect(streaks(daily, new Map(), TODAY, 1)).toEqual({ current: 0, best: 0, unit: "day" });
	});
});

describe("stats", () => {
	it("gives the month's done days and rate", () => {
		const rules: HabitRules = { repeat: parseRepeat("every day"), goal: 1 };
		const checkins = done("2026-11-30", "2026-12-01", "2026-12-02", "2026-12-14");
		// 14 days due before today, 3 done; today is still open.
		expect(monthStats(rules, checkins, "2026-12-01", TODAY)).toEqual({ done: 3, rate: 3 / 14 });
		expect(totalDone(rules, checkins)).toBe(4);
	});

	it("leaves out the rate for weekly habits", () => {
		const rules: HabitRules = { repeat: parseRepeat("3 per week"), goal: 1 };
		expect(monthStats(rules, done("2026-12-01"), "2026-12-01", TODAY)).toEqual({ done: 1 });
	});
});

describe("habit notes", () => {
	const note = ["---", "repeat: 3 per week", "goal: 8 glasses", "---", "Why: sleep better.", "", "- 2026-12-13 ✅", "- 2026-12-14 5 tired", ""].join("\n");

	it("reads properties and check-ins", () => {
		const habit = readHabit("Water", { repeat: "3 per week", goal: "8 glasses" }, note);
		expect(habit.rules).toEqual({ repeat: { kind: "weekly", times: 3 }, goal: 8, anchor: "2026-12-13" });
		expect(habit.unit).toBe("glasses");
		expect(habit.section).toBe("anytime");
		expect(habit.checkins.get("2026-12-14")).toEqual({ date: "2026-12-14", done: false, amount: 5, note: "tired" });
	});

	it("reads hand-written lines", () => {
		const map = parseCheckins(["- 2026-12-01 went for a run", "* 2026-12-02 ❌ sick", "- 2026-12-03 2", "- 2026-12-03 1.5", "- [ ] 2026-12-04 a task"].join("\n"));
		expect(map.get("2026-12-01")).toEqual({ date: "2026-12-01", done: true, note: "went for a run" });
		expect(map.get("2026-12-02")).toMatchObject({ done: false, amount: 0 });
		expect(map.get("2026-12-03")).toMatchObject({ amount: 3.5 });
		expect(map.has("2026-12-04")).toBe(false);
	});

	it("ignores dates in the frontmatter", () => {
		const map = parseCheckins(["---", "dates:", "- 2026-12-01", "---", "- 2026-12-02 ✅"].join("\n"));
		expect(Array.from(map.keys())).toEqual(["2026-12-02"]);
	});

	it("adds today's line after the others", () => {
		const next = setCheckin(note, TODAY, { date: TODAY, done: true });
		expect(next.split("\n").slice(-3)).toEqual(["- 2026-12-14 5 tired", "- 2026-12-15 ✅", ""]);
	});

	it("puts a past day in date order", () => {
		const next = setCheckin(note, "2026-12-10", { date: "2026-12-10", done: true });
		expect(next).toContain("\n- 2026-12-10 ✅\n- 2026-12-13 ✅\n");
	});

	it("replaces and removes a day's line", () => {
		const more = setCheckin(note, "2026-12-14", { date: "2026-12-14", done: false, amount: 6, note: "tired" });
		expect(more).toContain("- 2026-12-14 6 tired\n");
		const removed = setCheckin(note, "2026-12-13", null);
		expect(removed).not.toContain("2026-12-13");
		expect(removed).toContain("Why: sleep better.");
	});

	it("starts the list below other text, with a blank line", () => {
		const fresh = "---\nrepeat: every day\n---\nWhy: strength.\n";
		expect(setCheckin(fresh, TODAY, { date: TODAY, done: true })).toBe(
			"---\nrepeat: every day\n---\nWhy: strength.\n\n- 2026-12-15 ✅\n",
		);
		expect(setCheckin("---\nrepeat: daily\n---\n", TODAY, { date: TODAY, done: true })).toBe(
			"---\nrepeat: daily\n---\n- 2026-12-15 ✅\n",
		);
	});

	it("keeps Windows line endings", () => {
		const next = setCheckin("- 2026-12-14 ✅\r\n", TODAY, { date: TODAY, done: true });
		expect(next).toBe("- 2026-12-14 ✅\r\n- 2026-12-15 ✅\r\n");
	});

	it("formats check-ins", () => {
		expect(formatCheckin({ date: TODAY, done: false, amount: 2.5 })).toBe("- 2026-12-15 2.5");
		expect(formatCheckin({ date: TODAY, done: true, note: "legs" })).toBe("- 2026-12-15 ✅ legs");
	});

	it("writes a new habit note", () => {
		expect(habitNote({ repeat: parseRepeat("mon, thu"), goal: 8, unit: "glasses", section: "morning", icon: "💧" })).toBe(
			'---\nrepeat: mon, thu\ngoal: 8\nunit: "glasses"\nsection: morning\nicon: "💧"\n---\n',
		);
		expect(habitNote({ repeat: parseRepeat("every day"), section: "anytime" })).toBe("---\nrepeat: every day\n---\n");
	});
});
