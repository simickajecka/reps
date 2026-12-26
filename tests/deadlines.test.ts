import { describe, expect, it } from "vitest";
import { daysBetween } from "../src/dates";
import { byDeadline, closeDeadlines, dueLabel, urgency } from "../src/deadlines";
import { type TaskLine, parseTaskLine } from "../src/tasks/line";
import type { TaskRef } from "../src/tasks/store";

const TODAY = "2026-12-15";
const read = (line: string) => parseTaskLine(line) as TaskLine;
const refs = (lines: string[]) =>
	lines.map((raw, line) => ({ id: String(line), path: "Inbox.md", line, raw, task: read(raw) }) as TaskRef);

describe("daysBetween", () => {
	it("counts whole days, also over a clock change", () => {
		expect(daysBetween("2026-12-15", "2026-12-15")).toBe(0);
		expect(daysBetween("2026-12-15", "2027-01-01")).toBe(17);
		expect(daysBetween("2026-12-15", "2026-12-13")).toBe(-2);
		expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
		expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
	});
});

describe("urgency", () => {
	it.each([
		["2026-12-13", "late"],
		["2026-12-15", "now"],
		["2026-12-16", "now"],
		["2026-12-17", "soon"],
		["2026-12-22", "soon"],
		["2026-12-23", undefined],
	])("a task due %s is %s", (due, expected) => {
		expect(urgency(read(`- [ ] essay 📅 ${due}`), TODAY)).toBe(expected);
	});

	it("leaves out finished tasks and tasks without a deadline", () => {
		expect(urgency(read("- [x] essay 📅 2026-12-15"), TODAY)).toBeUndefined();
		expect(urgency(read("- [-] essay 📅 2026-12-15"), TODAY)).toBeUndefined();
		expect(urgency(read("- [ ] essay ⏳ 2026-12-15"), TODAY)).toBeUndefined();
	});
});

describe("dueLabel", () => {
	it.each([
		["2026-12-12", "3 days late"],
		["2026-12-14", "1 day late"],
		["2026-12-15", "Due today"],
		["2026-12-16", "Due tomorrow"],
		["2026-12-18", "3 days left"],
	])("%s -> %s", (due, label) => {
		expect(dueLabel(due, TODAY)).toBe(label);
	});
});

describe("closeDeadlines", () => {
	it("lists the closest first, wherever they are planned", () => {
		const found = closeDeadlines(
			refs([
				"- [ ] far 📅 2027-01-20",
				"- [ ] friday 📅 2026-12-18",
				"- [ ] planned ⏳ 2026-12-15 📅 2026-12-17",
				"- [ ] today 📅 2026-12-15",
				"- [ ] planned too late ⏳ 2026-12-16 📅 2026-12-14",
				"- [ ] no deadline ⏳ 2026-12-15",
				"- [x] done 📅 2026-12-16",
			]),
			TODAY,
		);
		expect(found.map((ref) => ref.task.text)).toEqual(["planned too late", "today", "planned", "friday"]);
	});

	it("leaves tasks from earlier days to the overdue list", () => {
		expect(closeDeadlines(refs(["- [ ] a 📅 2026-12-14", "- [ ] b ⏳ 2026-12-14 📅 2026-12-16"]), TODAY)).toEqual([]);
	});
});

describe("byDeadline", () => {
	it("puts close deadlines before everything else", () => {
		const tasks = ["- [ ] a", "- [ ] far 📅 2027-02-01", "- [ ] b 📅 2026-12-18", "- [ ] c 📅 2026-12-16"].map(read);
		expect(tasks.sort((a, b) => byDeadline(a, b, TODAY)).map((task) => task.text)).toEqual(["c", "b", "a", "far"]);
	});
});
