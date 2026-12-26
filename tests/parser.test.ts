import { describe, expect, it } from "vitest";
import { applyDefaults, formatTask, parseTask, setDeadlineWords, setPriorityToken, tasksToAdd } from "../src/parser";

// Tuesday 15 December 2026, 09:00 local time.
const NOW = new Date(2026, 11, 15, 9, 0);
const parse = (input: string) => parseTask(input, NOW);

describe("parseTask", () => {
	it("pulls out date, priority and tags", () => {
		expect(parse("read GRPO paper tomorrow !high #learn")).toEqual({
			description: "read GRPO paper #learn",
			priority: "high",
			scheduled: "2026-12-16",
			due: undefined,
			tags: ["#learn"],
		});
	});

	it("leaves plain text alone", () => {
		expect(parse("gym legs")).toMatchObject({
			description: "gym legs",
			priority: undefined,
			scheduled: undefined,
			due: undefined,
			tags: [],
		});
	});

	describe("dates", () => {
		it.each([
			["call mom in 3 days", "call mom", "2026-12-18"],
			["plan next week", "plan", "2026-12-22"],
			["do it today at 5pm", "do it", "2026-12-15"],
			["gym on friday", "gym", "2026-12-18"],
			["long run weekend", "long run", "2026-12-19"],
		])("%s -> scheduled", (input, description, scheduled) => {
			expect(parse(input)).toMatchObject({ description, scheduled, due: undefined });
		});

		it.each([
			["submit report due friday", "submit report", "2026-12-18"],
			["stats hw by dec 20", "stats hw", "2026-12-20"],
			["essay due on jan 5", "essay", "2027-01-05"],
			["pay rent by sat", "pay rent", "2026-12-19"],
			["ML project deadline jan 5", "ML project", "2027-01-05"],
			["report due friday about the monday meeting", "report about the monday meeting", "2026-12-18"],
		])("%s -> due", (input, description, due) => {
			expect(parse(input)).toMatchObject({ description, due, scheduled: undefined });
		});

		it.each([
			"read sun tzu",
			"sat exam prep",
			"review March notes",
			"next month budget",
			"chapter 4 exercises",
			"3 sets of 10",
		])("does not read a date from %j", (input) => {
			const task = parse(input);
			expect(task.description).toBe(input);
			expect(task.scheduled).toBeUndefined();
			expect(task.due).toBeUndefined();
		});

		it("accepts short day names after on/by/due", () => {
			expect(parse("gym on mon")).toMatchObject({ description: "gym", scheduled: "2026-12-21" });
		});

		it("ignores dates inside tags and links", () => {
			expect(parse("notes #monday-review").scheduled).toBeUndefined();
			expect(parse("read [[Friday meeting]]").scheduled).toBeUndefined();
			const planned = parse("[[Week 3 due friday]] tomorrow 10-12");
			expect(planned.description).toBe("[[Week 3 due friday]]");
			expect([planned.startTime, planned.endTime, planned.due]).toEqual(["10:00", "12:00", undefined]);
			expect(parse("[May notes](AI/May%20notes.md) in 3 days").description).toBe("[May notes](AI/May%20notes.md)");
			expect(parse("see https://example.com/tomorrow").scheduled).toBeUndefined();
		});
	});

	describe("a day and a deadline", () => {
		const both = (input: string) => formatTask(parse(input));

		it.each([
			["write essay tomorrow due friday", "- [ ] write essay ⏳ 2026-12-16 📅 2026-12-18"],
			["write essay due friday tomorrow", "- [ ] write essay ⏳ 2026-12-16 📅 2026-12-18"],
			["write essay due friday, on thursday #uni", "- [ ] write essay #uni ⏳ 2026-12-17 📅 2026-12-18"],
			["tomorrow write essay by dec 20", "- [ ] write essay ⏳ 2026-12-16 📅 2026-12-20"],
			["write essay tomorrow 10-12 due friday !high", "- [ ] 10:00 - 12:00 write essay ⏫ ⏳ 2026-12-16 📅 2026-12-18"],
			["write essay tomorrow at 18h due in 3 days", "- [ ] 18:00 write essay ⏳ 2026-12-16 📅 2026-12-18"],
			["write essay at 10 due friday", "- [ ] 10:00 write essay ⏳ 2026-12-15 📅 2026-12-18"],
		])("%s", (input, line) => {
			expect(both(input)).toBe(line);
		});

		it("keeps the hour of a deadline in the text, because the time in front is when you do it", () => {
			expect(both("write essay tomorrow 10-12 due friday 18:00")).toBe(
				"- [ ] 10:00 - 12:00 write essay by 18:00 ⏳ 2026-12-16 📅 2026-12-18",
			);
			expect(both("write essay due friday 18:00")).toBe("- [ ] 18:00 write essay 📅 2026-12-18");
		});

		it("leaves a second day in the text when neither is a deadline", () => {
			expect(both("gym on friday, not on sunday")).toBe("- [ ] gym not on sunday ⏳ 2026-12-18");
		});
	});

	it("leaves repeats in the text instead of taking one of their days", () => {
		expect(parse("gym every monday")).toMatchObject({ description: "gym every monday", scheduled: undefined });
		expect(parse("pay rent every other friday")).toMatchObject({ description: "pay rent every other friday", scheduled: undefined });
	});

	describe("times", () => {
		it.each([
			["study PPO tomorrow 10:00-12:00", "study PPO", "2026-12-16", "10:00", "12:00"],
			["monthly meeting today 10-12", "monthly meeting", "2026-12-15", "10:00", "12:00"],
			["lecture friday from 14 to 16", "lecture", "2026-12-18", "14:00", "16:00"],
			["read paper friday at 9", "read paper", "2026-12-18", "09:00", undefined],
			["party tomorrow 22-24", "party", "2026-12-16", "22:00", "23:59"],
			["party tomorrow 22:00-00:00", "party", "2026-12-16", "22:00", "23:59"],
			["party tomorrow 23-1", "party", "2026-12-16", "23:00", "23:59"],
			["read tomorrow 10-9", "read", "2026-12-16", "10:00", undefined],
			["standup 10am-10:30am", "standup", "2026-12-15", "10:00", "10:30"],
			["exam prep 9:30", "exam prep", "2026-12-15", "09:30", undefined],
			["review at 18h", "review", "2026-12-15", "18:00", undefined],
			["gym tomorrow 18h", "gym", "2026-12-16", "18:00", undefined],
			["read tomorrow at 7h #learn !high", "read #learn", "2026-12-16", "07:00", undefined],
		])("%s", (input, description, scheduled, startTime, endTime) => {
			expect(parse(input)).toMatchObject({ description, scheduled, startTime, endTime });
		});

		it("does not read hour ranges without a date", () => {
			expect(parse("chapters 1-3")).toMatchObject({ description: "chapters 1-3", startTime: undefined });
			expect(parse("pages 10-20")).toMatchObject({ description: "pages 10-20", scheduled: undefined });
		});

		it("keeps a date when the time word is vague", () => {
			expect(parse("review notes tonight")).toMatchObject({ scheduled: "2026-12-15", startTime: undefined });
		});

		it("writes times first, like Day Planner", () => {
			expect(formatTask(parse("study PPO tomorrow 10-12 #learn"), { taskTag: "#task" })).toBe(
				"- [ ] 10:00 - 12:00 #task study PPO #learn ⏳ 2026-12-16",
			);
			expect(formatTask(parse("call at 9"))).toBe("- [ ] 09:00 call ⏳ 2026-12-15");
		});
	});

	describe("priority", () => {
		it.each([
			["!highest", "highest"],
			["!high", "high"],
			["!h", "high"],
			["!medium", "medium"],
			["!m", "medium"],
			["!low", "low"],
			["!lowest", "lowest"],
		])("%s", (token, priority) => {
			expect(parse(`tidy desk ${token}`)).toMatchObject({ description: "tidy desk", priority });
		});

		it("works at the start of the line and is case-insensitive", () => {
			expect(parse("!HIGH tidy desk")).toMatchObject({ description: "tidy desk", priority: "high" });
		});

		it("keeps the first priority and drops the rest", () => {
			expect(parse("tidy !low desk !high")).toMatchObject({
				description: "tidy desk",
				priority: "low",
			});
		});

		it("does not eat exclamation marks inside words", () => {
			expect(parse("wow!high").description).toBe("wow!high");
		});
	});

	it("strips a typed checkbox", () => {
		expect(parse("- [ ] buy creatine").description).toBe("buy creatine");
		expect(parse("[] buy creatine").description).toBe("buy creatine");
	});

	it("does not treat C# as a tag", () => {
		expect(parse("C# notes").tags).toEqual([]);
	});
});

describe("formatTask", () => {
	it("writes the Tasks plugin format", () => {
		const line = formatTask(parse("read GRPO paper tomorrow !high #learn"));
		expect(line).toBe("- [ ] read GRPO paper #learn ⏫ ⏳ 2026-12-16");
	});

	it("puts due after scheduled-style fields", () => {
		const line = formatTask(parse("essay due jan 5 !m"), { created: "2026-12-15" });
		expect(line).toBe("- [ ] essay 🔼 ➕ 2026-12-15 📅 2027-01-05");
	});

	it("prepends the global filter tag once", () => {
		expect(formatTask(parse("gym legs"), { taskTag: "#task" })).toBe("- [ ] #task gym legs");
		expect(formatTask(parse("gym #task legs"), { taskTag: "#task" })).toBe("- [ ] gym #task legs");
	});
});

describe("applyDefaults", () => {
	it("uses the clicked day and slot when the text has no date", () => {
		expect(applyDefaults(parse("study"), { date: "2026-12-18", startTime: "10:00", endTime: "11:00" })).toMatchObject({
			scheduled: "2026-12-18",
			startTime: "10:00",
			endTime: "11:00",
		});
	});

	it("lets the text win", () => {
		expect(applyDefaults(parse("study tomorrow"), { date: "2026-12-18", startTime: "10:00" })).toMatchObject({
			scheduled: "2026-12-16",
		});
		expect(applyDefaults(parse("study tomorrow"), { date: "2026-12-18", startTime: "10:00" }).startTime).toBeUndefined();
	});

	it.each(["gym at 18:00", "gym 18h"])("keeps the picked day when %j only gives a time", (text) => {
		expect(applyDefaults(parse(text), { date: "2026-12-18", startTime: "10:00", endTime: "11:00" })).toMatchObject({
			description: "gym",
			scheduled: "2026-12-18",
			startTime: "18:00",
			endTime: undefined,
		});
	});

	it("plans a task with a deadline only on a day that was picked", () => {
		const essay = parse("essay due friday");
		expect(applyDefaults(essay, { date: "2026-12-15" })).toMatchObject({ scheduled: undefined, due: "2026-12-18" });
		expect(applyDefaults(essay, { date: "2026-12-15", picked: true })).toMatchObject({
			scheduled: "2026-12-15",
			due: "2026-12-18",
		});
		const timed = applyDefaults(parse("essay due friday 18:00"), {
			date: "2026-12-16",
			startTime: "10:00",
			endTime: "12:00",
		});
		expect(formatTask(timed)).toBe("- [ ] 10:00 - 12:00 essay by 18:00 ⏳ 2026-12-16 📅 2026-12-18");
	});

	it("keeps the deadline when only a time was given for the day", () => {
		expect(applyDefaults(parse("essay at 10 due friday"), { date: "2026-12-17" })).toMatchObject({
			scheduled: "2026-12-17",
			startTime: "10:00",
			due: "2026-12-18",
		});
		expect(applyDefaults(parse("call the bank, due at 10"), { date: "2026-12-17" })).toMatchObject({
			scheduled: undefined,
			due: "2026-12-17",
		});
	});

	it("still moves a time that has passed today to tomorrow", () => {
		expect(applyDefaults(parse("gym at 8:00"), { date: "2026-12-15" })).toMatchObject({
			scheduled: "2026-12-16",
			startTime: "08:00",
		});
	});
});

describe("tasksToAdd", () => {
	const dates = ["2026-12-15", "2026-12-18", "2026-12-21"];
	const lines = (text: string) => tasksToAdd(parse(text), { dates }).map((task) => formatTask(task));

	it("adds the task once on each selected day", () => {
		expect(lines("gym #health !low")).toEqual([
			"- [ ] gym #health 🔽 ⏳ 2026-12-15",
			"- [ ] gym #health 🔽 ⏳ 2026-12-18",
			"- [ ] gym #health 🔽 ⏳ 2026-12-21",
		]);
	});

	it("uses a typed time on every day, even one that has passed today", () => {
		expect(lines("gym at 8:00")).toEqual([
			"- [ ] 08:00 gym ⏳ 2026-12-15",
			"- [ ] 08:00 gym ⏳ 2026-12-18",
			"- [ ] 08:00 gym ⏳ 2026-12-21",
		]);
	});

	it("adds one task when the text names its own day", () => {
		expect(lines("gym tomorrow")).toEqual(["- [ ] gym ⏳ 2026-12-16"]);
	});

	it("puts the deadline on each of the selected days", () => {
		expect(lines("revise due dec 24")).toEqual([
			"- [ ] revise ⏳ 2026-12-15 📅 2026-12-24",
			"- [ ] revise ⏳ 2026-12-18 📅 2026-12-24",
			"- [ ] revise ⏳ 2026-12-21 📅 2026-12-24",
		]);
	});

	it("adds one task when no days are selected", () => {
		expect(tasksToAdd(parse("gym"), { date: "2026-12-18" })).toHaveLength(1);
		expect(tasksToAdd(parse("gym"))[0].scheduled).toBeUndefined();
	});
});

describe("setDeadlineWords", () => {
	const set = (text: string, words: string | null) => setDeadlineWords(text, words, NOW);

	it("adds, replaces and removes the deadline", () => {
		expect(set("essay tomorrow #uni", "in 3 days")).toBe("essay tomorrow #uni due in 3 days");
		expect(set("essay due friday #uni", "tomorrow")).toBe("essay #uni due tomorrow");
		expect(set("essay tomorrow due friday", null)).toBe("essay tomorrow");
		expect(set("", "tomorrow")).toBe("due tomorrow");
	});

	it("is read back the same way", () => {
		expect(parse(set("essay tomorrow", "in 7 days"))).toMatchObject({
			description: "essay",
			scheduled: "2026-12-16",
			due: "2026-12-22",
		});
	});
});

describe("setPriorityToken", () => {
	it("replaces the priority word", () => {
		expect(setPriorityToken("read !low paper", "high")).toBe("read paper !high");
		expect(setPriorityToken("read paper !h", null)).toBe("read paper");
	});
});
