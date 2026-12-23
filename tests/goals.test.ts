import { describe, expect, it } from "vitest";
import { parseRecords } from "../src/focus/log";
import { cleanTag, currentGoals, goalYear, goalsOf, readGoal, timeLeft, workLabel, workOn, yearNote } from "../src/goals";
import { parseTaskLine } from "../src/tasks/line";
import type { TaskRef } from "../src/tasks/store";

function ref(path: string, raw: string, line = 0): TaskRef {
	const task = parseTaskLine(raw);
	if (!task) throw new Error(`not a task: ${raw}`);
	return { id: `${path}:${line}`, path, line, raw, task };
}

const names = (refs: TaskRef[]) => refs.map((each) => each.task.text);

describe("year notes", () => {
	it("tells them from other notes", () => {
		expect(goalYear(yearNote("2027"))).toBe("2027");
		expect(goalYear("Inbox.md")).toBeUndefined();
		expect(goalYear("Years/2027 ideas.md")).toBeUndefined();
		expect(goalYear("Old/Years/2027.md")).toBeUndefined();
	});

	it("lists a year's goals by deadline, without cancelled ones", () => {
		const refs = [
			ref("Years/2027.md", "- [ ] Model #work 📅 2027-06-30"),
			ref("Years/2027.md", "- [x] Guide #learn 📅 2027-03-31 ✅ 2027-03-02"),
			ref("Years/2027.md", "- [-] Blog #learn 📅 2027-01-31"),
			ref("Years/2028.md", "- [ ] Thesis #study 📅 2028-05-31"),
			ref("Inbox.md", "- [ ] Buy milk 📅 2027-01-02"),
		];
		expect(names(goalsOf(refs, "2027"))).toEqual(["Guide #learn", "Model #work"]);
		expect(names(currentGoals(refs, "2027"))).toEqual(["Model #work"]);
	});

	it("moves on to next year when nothing is left this year", () => {
		const refs = [
			ref("Years/2026.md", "- [x] Exam #study 📅 2026-12-01"),
			ref("Years/2027.md", "- [ ] Model #work 📅 2027-06-30"),
		];
		expect(names(currentGoals(refs, "2026"))).toEqual(["Model #work"]);
		expect(currentGoals(refs, "2025")).toEqual([]);
	});
});

describe("readGoal", () => {
	const read = (raw: string, taskTag?: string) => readGoal(ref("Years/2027.md", raw).task, taskTag);

	it("takes the goal apart", () => {
		expect(read("- [ ] Valuation model in use #work 📅 2027-03-31")).toEqual({
			text: "Valuation model in use",
			tag: "#work",
			deadline: "2027-03-31",
		});
	});

	it("leaves out the tag every task has", () => {
		expect(read("- [ ] #task Read 12 papers #learn 📅 2027-12-31", "#task")).toMatchObject({
			text: "Read 12 papers",
			tag: "#learn",
		});
	});

	it("copes with goals written by hand", () => {
		expect(read("- [ ] Run a marathon")).toEqual({ text: "Run a marathon", tag: "", deadline: "" });
		expect(read("- [ ] Ship it #work #ml ⏳ 2027-02-01")).toEqual({
			text: "Ship it #ml",
			tag: "#work",
			deadline: "2027-02-01",
		});
	});
});

describe("work on a goal", () => {
	const goal = { text: "Model", tag: "#work", deadline: "2027-06-30" };
	const days = ["2027-01-04", "2027-01-05", "2027-01-06"];

	it("counts tasks and focus time with its tag on the days shown", () => {
		const refs = [
			ref("Inbox.md", "- [ ] Clean data #work ⏳ 2027-01-04"),
			ref("Inbox.md", "- [x] Plot errors #Work ⏳ 2027-01-05 ✅ 2027-01-05"),
			ref("Inbox.md", "- [-] Dropped #work ⏳ 2027-01-05"),
			ref("Inbox.md", "- [ ] Next week #work ⏳ 2027-01-12"),
			ref("Inbox.md", "- [ ] Homework #study 📅 2027-01-05"),
			ref("Years/2027.md", "- [ ] Model #work 📅 2027-01-06"),
		];
		const records = parseRecords(
			["- 2027-01-04 09:00 - 09:50 ⏱ 50m Clean data #work", "- 2027-01-03 09:00 - 09:50 ⏱ 50m #work", "- 2027-01-05 09:00 - 09:25 🍅 25m #learn"].join("\n"),
		);
		expect(workOn(goal, days, refs, records)).toEqual({ tasks: 2, done: 1, minutes: 50 });
	});

	it("counts nothing without a tag", () => {
		const refs = [ref("Inbox.md", "- [ ] Clean data ⏳ 2027-01-04")];
		expect(workOn({ ...goal, tag: "" }, days, refs, [])).toEqual({ tasks: 0, done: 0, minutes: 0 });
	});

	it("puts it in words", () => {
		expect(workLabel({ tasks: 0, done: 0, minutes: 0 })).toBe("");
		expect(workLabel({ tasks: 1, done: 0, minutes: 0 })).toBe("1 task");
		expect(workLabel({ tasks: 3, done: 1, minutes: 50 })).toBe("1 of 3 tasks done, 50m focus");
		expect(workLabel({ tasks: 0, done: 0, minutes: 90 })).toBe("1h 30m focus");
	});
});

describe("timeLeft", () => {
	it("goes from weeks to days", () => {
		expect(timeLeft("2026-12-23", "2027-03-31")).toBe("14 weeks left");
		expect(timeLeft("2027-01-01", "2027-01-16")).toBe("2 weeks left");
		expect(timeLeft("2027-01-01", "2027-01-15")).toBe("14 days left");
		expect(timeLeft("2027-01-01", "2027-01-02")).toBe("1 day left");
		expect(timeLeft("2027-01-01", "2027-01-01")).toBe("Last day");
		expect(timeLeft("2027-01-03", "2027-01-01")).toBe("2 days late");
	});
});

describe("cleanTag", () => {
	it("accepts a tag with or without the #", () => {
		expect(["work", "#work", " # work ", "deep work", "", "#"].map(cleanTag)).toEqual(["#work", "#work", "#work", "#deep-work", "", ""]);
	});
});
