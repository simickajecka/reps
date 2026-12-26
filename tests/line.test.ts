import { describe, expect, it } from "vitest";
import {
	applyEdit,
	parseTaskLine,
	removeTask,
	setDateField,
	setPriority,
	setStatus,
	setText,
	setTime,
	type TaskEdit,
	toggleDone,
} from "../src/tasks/line";

describe("parseTaskLine", () => {
	it("reads every field", () => {
		const line =
			"- [ ] read GRPO paper #learn ⏫ 🔁 every week ➕ 2026-12-01 🛫 2026-12-10 ⏳ 2026-12-16 📅 2026-12-20";
		expect(parseTaskLine(line)).toEqual({
			status: " ",
			text: "read GRPO paper #learn",
			tags: ["#learn"],
			priority: "high",
			recurrence: "every week",
			created: "2026-12-01",
			start: "2026-12-10",
			scheduled: "2026-12-16",
			due: "2026-12-20",
		});
	});

	it("reads done and cancelled tasks", () => {
		expect(parseTaskLine("- [x] essay ✅ 2026-12-14")).toMatchObject({ status: "x", text: "essay", done: "2026-12-14" });
		expect(parseTaskLine("* [-] old idea ❌ 2026-12-14")).toMatchObject({ status: "-", cancelled: "2026-12-14" });
	});

	it("accepts alternative emoji, variation selectors and numbered lists", () => {
		expect(parseTaskLine("1. [ ] exam 🗓️ 2027-01-10 ⌛ 2027-01-08")).toMatchObject({
			text: "exam",
			due: "2027-01-10",
			scheduled: "2027-01-08",
		});
	});

	it("keeps indentation-independent text and drops ids and block links", () => {
		expect(parseTaskLine("    - [ ] nested 🆔 abc123 ⛔ def456 ^block-1")).toMatchObject({ text: "nested" });
	});

	it("ignores lines that aren't tasks", () => {
		expect(parseTaskLine("- plain bullet")).toBeNull();
		expect(parseTaskLine("not a list")).toBeNull();
	});
});

describe("setDateField", () => {
	it("replaces an existing date in place", () => {
		expect(setDateField("- [ ] a ⏳ 2026-12-16 📅 2026-12-20", "scheduled", "2026-12-18")).toBe(
			"- [ ] a ⏳ 2026-12-18 📅 2026-12-20",
		);
	});

	it("adds a missing date at the end, before a block link", () => {
		expect(setDateField("- [ ] a ⏫", "scheduled", "2026-12-18")).toBe("- [ ] a ⏫ ⏳ 2026-12-18");
		expect(setDateField("- [ ] a ^id1", "due", "2026-12-18")).toBe("- [ ] a 📅 2026-12-18 ^id1");
	});

	it("removes a date", () => {
		expect(setDateField("- [ ] a ⏳ 2026-12-16 📅 2026-12-20", "scheduled", null)).toBe("- [ ] a 📅 2026-12-20");
	});

	it("collapses duplicates", () => {
		expect(setDateField("- [ ] a ⏳ 2026-12-16 ⏳ 2026-12-17", "scheduled", "2026-12-18")).toBe(
			"- [ ] a ⏳ 2026-12-18",
		);
	});
});

describe("times", () => {
	it("reads a leading time range", () => {
		expect(parseTaskLine("- [ ] 10:00 - 12:00 study PPO #learn ⏳ 2026-12-16")).toMatchObject({
			text: "study PPO #learn",
			startTime: "10:00",
			endTime: "12:00",
			scheduled: "2026-12-16",
		});
		const call = parseTaskLine("- [ ] 9:05 call");
		expect(call).toMatchObject({ text: "call", startTime: "09:05" });
		expect(call?.endTime).toBeUndefined();
	});

	it("reads a task that ends at midnight or after it", () => {
		expect(parseTaskLine("- [ ] 22:00 - 24:00 party")).toMatchObject({ text: "party", startTime: "22:00", endTime: "23:59" });
		expect(parseTaskLine("- [ ] 23:00 - 01:00 party")).toMatchObject({ text: "party", startTime: "23:00", endTime: "01:00" });
	});

	it("leaves numbers that aren't times alone", () => {
		const rounds = parseTaskLine("- [ ] 25:00 rounds");
		expect(rounds?.text).toBe("25:00 rounds");
		expect(rounds?.startTime).toBeUndefined();
		expect(parseTaskLine("- [ ] read 10:00 notes")?.startTime).toBeUndefined();
	});

	it("sets, replaces and removes the time", () => {
		expect(setTime("- [ ] study ⏳ 2026-12-16", "10:00", "11:30")).toBe("- [ ] 10:00 - 11:30 study ⏳ 2026-12-16");
		expect(setTime("- [ ] 10:00 - 11:30 study", "14:00", "15:30")).toBe("- [ ] 14:00 - 15:30 study");
		expect(setTime("  - [x] 10:00 study", null)).toBe("  - [x] study");
	});
});

describe("setPriority", () => {
	it("replaces, adds and removes the priority", () => {
		expect(setPriority("- [ ] a ⏫ ⏳ 2026-12-16", "low")).toBe("- [ ] a ⏳ 2026-12-16 🔽");
		expect(setPriority("- [ ] a", "highest")).toBe("- [ ] a 🔺");
		expect(setPriority("- [ ] a 🔼 ⏳ 2026-12-16", null)).toBe("- [ ] a ⏳ 2026-12-16");
	});
});

describe("toggleDone", () => {
	it("checks off with a done date and reopens without it", () => {
		const done = toggleDone("- [ ] a ⏳ 2026-12-16", "2026-12-15");
		expect(done).toBe("- [x] a ⏳ 2026-12-16 ✅ 2026-12-15");
		expect(toggleDone(done, "2026-12-15")).toBe("- [ ] a ⏳ 2026-12-16");
	});

	it("keeps indentation", () => {
		expect(setStatus("  - [ ] a", "x")).toBe("  - [x] a");
	});
});

describe("setText", () => {
	it("keeps the time, fields and block id", () => {
		expect(
			setText("  - [/] 10:00 - 12:00 read #learn ⏫ 🔁 every week on Friday ➕ 2026-12-01 ⏳ 2026-12-16 🆔 ab12 ^note-1", "write #work"),
		).toBe("  - [/] 10:00 - 12:00 write #work ⏫ 🔁 every week on Friday ➕ 2026-12-01 ⏳ 2026-12-16 🆔 ab12 ^note-1");
	});

	it("collects text written between fields", () => {
		expect(setText("- [ ] call 📅 2026-12-20 mom #family", "call dad")).toBe("- [ ] call dad 📅 2026-12-20");
	});

	it("takes special characters as they are", () => {
		expect(setText("- [ ] pay ⏳ 2026-12-16", "pay $& and $1")).toBe("- [ ] pay $& and $1 ⏳ 2026-12-16");
	});
});

describe("applyEdit", () => {
	const line = "- [ ] 10:00 - 12:00 read about Friday #learn ⏫ 📅 2026-12-20 ⏳ 2026-12-16 ^id";
	const same: TaskEdit = {
		text: "read about Friday #learn",
		scheduled: "2026-12-16",
		due: "2026-12-20",
		startTime: "10:00",
		endTime: "12:00",
		priority: "high",
	};

	it("changes nothing when nothing was edited", () => {
		expect(applyEdit(line, same)).toBe(line);
		const odd = "* [ ]  read   twice ⏳ 2026-12-16  #a ";
		const task = parseTaskLine(odd);
		expect(
			applyEdit(odd, {
				text: task?.text ?? "",
				scheduled: "2026-12-16",
				due: null,
				startTime: null,
				endTime: null,
				priority: null,
			}),
		).toBe(odd);
	});

	it("changes the text, day, time and priority together", () => {
		const edited = applyEdit(line, {
			...same,
			text: "read tomorrow",
			scheduled: "2026-12-18",
			startTime: "14:00",
			endTime: null,
			priority: "low",
		});
		expect(edited).toBe("- [ ] 14:00 read tomorrow 📅 2026-12-20 ⏳ 2026-12-18 🔽 ^id");
	});

	it("removes the day and time", () => {
		const edited = applyEdit(line, { ...same, scheduled: null, startTime: null, endTime: null, priority: null });
		expect(edited).toBe("- [ ] read about Friday #learn 📅 2026-12-20 ^id");
	});
});

describe("applyEdit with a deadline", () => {
	const edit: TaskEdit = {
		text: "essay",
		scheduled: null,
		due: null,
		startTime: null,
		endTime: null,
		priority: null,
	};

	it("changes the day and the deadline on their own", () => {
		const line = "- [ ] essay 📅 2026-12-20";
		expect(applyEdit(line, { ...edit, scheduled: "2026-12-18", due: "2026-12-20" })).toBe(
			"- [ ] essay 📅 2026-12-20 ⏳ 2026-12-18",
		);
		expect(applyEdit(line, { ...edit, due: "2026-12-22" })).toBe("- [ ] essay 📅 2026-12-22");
		expect(applyEdit(line, edit)).toBe("- [ ] essay");
	});
});

describe("removeTask", () => {
	it("removes only the task's line", () => {
		expect(removeTask(["# Inbox", "- [ ] a", "- [ ] b", ""], 1)).toEqual(["# Inbox", "- [ ] b", ""]);
		expect(removeTask(["- [ ] a"], 0)).toEqual([]);
	});

	it("refuses when lines hang under the task", () => {
		expect(() => removeTask(["- [ ] a", "\t- [ ] sub", "- [ ] b"], 0)).toThrow(/lines under it/);
	});
});
