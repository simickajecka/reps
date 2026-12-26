import { describe, expect, it } from "vitest";
import { dayLoads, laterNote, loadLabel, unsorted } from "../src/sort";
import { parseTaskLine, removeTask, taskBlock } from "../src/tasks/line";
import type { TaskRef } from "../src/tasks/store";

function refs(path: string, lines: string[]): TaskRef[] {
	return lines.map((raw, line) => {
		const task = parseTaskLine(raw);
		if (!task) throw new Error(`not a task: ${raw}`);
		return { id: `${path}:${line}`, path, line, raw, task };
	});
}

describe("sorting the inbox", () => {
	it("finds the open tasks without a day, in the order they were written", () => {
		const inbox = refs("Inbox.md", [
			"- [ ] Buy creatine",
			"- [ ] Read ⏳ 2026-12-27",
			"- [ ] Pay rent 📅 2027-01-01",
			"- [x] Old one",
			"- [-] Dropped",
			"- [/] Started #work",
			"\t- [ ] Subtask",
			"> - [ ] In a callout",
		]);
		const elsewhere = refs("Trip.md", ["- [ ] Pack"]);
		const names = unsorted([...elsewhere, ...inbox].reverse(), "Inbox.md").map((ref) => ref.task.text);
		expect(names).toEqual(["Buy creatine", "Started #work"]);
	});

	it("counts the open tasks of each day", () => {
		const loads = dayLoads(
			refs("Inbox.md", [
				"- [ ] a ⏳ 2026-12-27",
				"- [ ] b 📅 2026-12-27",
				"- [x] c ⏳ 2026-12-27 ✅ 2026-12-27",
				"- [ ] d ⏳ 2026-12-28 📅 2026-12-30",
				"- [ ] e",
			]),
		);
		expect(Object.fromEntries(loads)).toEqual({ "2026-12-27": 2, "2026-12-28": 1 });
		expect([0, 1, 4].map(loadLabel)).toEqual(["Nothing yet", "1 task", "4 tasks"]);
	});

	it("keeps the Later note next to the inbox", () => {
		expect(laterNote("Inbox.md")).toBe("Later.md");
		expect(laterNote("Tasks/New/Inbox.md")).toBe("Tasks/New/Later.md");
	});
});

describe("a task with lines under it", () => {
	const lines = ["- [ ] Trip", "\t- [ ] Trains", "", "\tnote", "", "- [ ] Next"];

	it("takes everything under it, and nothing after", () => {
		expect(taskBlock(lines, 0)).toEqual(["- [ ] Trip", "\t- [ ] Trains", "", "\tnote"]);
		expect(taskBlock(lines, 1)).toEqual(["\t- [ ] Trains"]);
		expect(taskBlock(lines, 5)).toEqual(["- [ ] Next"]);
	});

	it("works in a callout too", () => {
		const callout = ["> [!todo]", "> - [ ] Trip ⏳ 2026-12-27", ">   - [ ] Trains", ">", "> Text", "- [ ] Next"];
		expect(parseTaskLine(callout[1])).toMatchObject({ text: "Trip", scheduled: "2026-12-27" });
		expect(taskBlock(callout, 1)).toEqual(callout.slice(1, 3));
		expect(() => removeTask(callout, 1)).toThrow("lines under it");
	});

	it("can't be deleted from outside its note", () => {
		expect(() => removeTask(lines, 0)).toThrow("lines under it");
		expect(removeTask(lines, 5)).toEqual(lines.slice(0, 5));
	});
});
