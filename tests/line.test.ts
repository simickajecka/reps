import { describe, expect, it } from "vitest";
import { parseTaskLine, setDateField, setPriority, setStatus, toggleDone } from "../src/tasks/line";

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
