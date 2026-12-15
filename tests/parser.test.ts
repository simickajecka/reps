import { describe, expect, it } from "vitest";
import { formatTask, parseTask } from "../src/parser";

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
