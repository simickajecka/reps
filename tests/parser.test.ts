import { describe, expect, it } from "vitest";
import { applyDefaults, formatTask, parseTask, setPriorityToken } from "../src/parser";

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
			expect(parse("see https://example.com/tomorrow").scheduled).toBeUndefined();
		});
	});

	describe("times", () => {
		it.each([
			["study PPO tomorrow 10:00-12:00", "study PPO", "2026-12-16", "10:00", "12:00"],
			["monthly meeting today 10-12", "monthly meeting", "2026-12-15", "10:00", "12:00"],
			["lecture friday from 14 to 16", "lecture", "2026-12-18", "14:00", "16:00"],
			["read paper friday at 9", "read paper", "2026-12-18", "09:00", undefined],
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
});

describe("setPriorityToken", () => {
	it("replaces the priority word", () => {
		expect(setPriorityToken("read !low paper", "high")).toBe("read paper !high");
		expect(setPriorityToken("read paper !h", null)).toBe("read paper");
	});
});
