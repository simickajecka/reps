import { describe, expect, it } from "vitest";
import { HOUR, bar, block, button, day, el, useObsidian } from "./app";

const obs = useObsidian();
const inbox = (...lines: string[]) => obs.notes({ "Inbox.md": `${lines.join("\n")}\n` });

describe("views", () => {
	it("draws every view", async () => {
		await inbox(`- [ ] 09:00 - 10:00 Report #study ⏫ ⏳ ${day(0)} 📅 ${day(3)}`, `- [ ] Buy milk ⏳ ${day(0)}`);
		for (const view of ["Day", "3 days", "Week", "Month"] as const) {
			await obs.planner(view);
			await expect.poll(() => obs.page.text(el(".reps-body")), { message: view }).toContain("Report");
		}
		await obs.planner("Year");
		await expect.poll(() => obs.page.count(".reps-year-name")).toBe(12);
	});
});

describe("dragging a block", () => {
	it("moves it to another time, and the deadline stays", async () => {
		await inbox(`- [ ] 09:00 - 10:00 Report ⏳ ${day(0)} 📅 ${day(3)}`);
		await obs.planner();
		const { left, top } = await obs.page.rect(block("Report"));
		await obs.page.drag({ x: left + 200, y: top + 20 }, { x: left + 200, y: top + 20 + 2 * HOUR });
		await expect.poll(() => obs.lines("Report")).toEqual([`- [ ] 11:00 - 12:00 Report ⏳ ${day(0)} 📅 ${day(3)}`]);
	});

	it("moves it to another day, and the deadline stays", async () => {
		await inbox(`- [ ] 09:00 - 10:00 Report ⏳ ${day(0)} 📅 ${day(3)}`);
		await obs.planner("3 days");
		const { x, top } = await obs.page.rect(block("Report"));
		const tomorrow = await obs.hour(day(1), 9);
		await obs.page.drag({ x, y: top + 20 }, { x: tomorrow.x, y: top + 20 });
		await expect.poll(() => obs.lines("Report")).toEqual([`- [ ] 09:00 - 10:00 Report ⏳ ${day(1)} 📅 ${day(3)}`]);
	});

	it("plans a task that only had a deadline", async () => {
		await inbox(`- [ ] 09:00 - 10:00 Oral exam 📅 ${day(0)}`);
		await obs.planner("3 days");
		const { x, top } = await obs.page.rect(block("Oral exam"));
		const tomorrow = await obs.hour(day(1), 9);
		await obs.page.drag({ x, y: top + 20 }, { x: tomorrow.x, y: top + 20 });
		await expect.poll(() => obs.lines("Oral exam")).toEqual([`- [ ] 09:00 - 10:00 Oral exam 📅 ${day(0)} ⏳ ${day(1)}`]);
	});

	it("changes its length at the bottom edge", async () => {
		await inbox(`- [ ] 09:00 - 10:00 Report ⏳ ${day(0)}`);
		await obs.planner();
		const { x, y } = await obs.page.rect(`${block("Report")}?.querySelector(".reps-block-resize")`);
		await obs.page.drag({ x, y }, { x, y: y + HOUR / 2 });
		await expect.poll(() => obs.lines("Report")).toEqual([`- [ ] 09:00 - 10:30 Report ⏳ ${day(0)}`]);
	});

	it("ends at 23:59 at the end of the day", async () => {
		await inbox(`- [ ] 20:00 - 22:00 Late ⏳ ${day(0)}`);
		await obs.planner("Day", 24);
		const { left, top } = await obs.page.rect(block("Late"));
		await obs.page.drag({ x: left + 200, y: top + 20 }, { x: left + 200, y: top + 20 + 3.5 * HOUR });
		await expect.poll(() => obs.lines("Late")).toEqual([`- [ ] 22:00 - 23:59 Late ⏳ ${day(0)}`]);
	});

	it("puts it back with Esc", async () => {
		const line = `- [ ] 09:00 - 10:00 Report ⏳ ${day(0)}`;
		await inbox(line);
		await obs.planner();
		const { left, top } = await obs.page.rect(block("Report"));
		await obs.page.drag({ x: left + 200, y: top + 20 }, { x: left + 200, y: top + 20 + 2 * HOUR }, { escape: true });
		await expect.poll(() => obs.page.text(block("Report"))).toContain("09:00");
		expect(await obs.lines("Report")).toEqual([line]);
		expect(await obs.page.count(".modal")).toBe(0);
	});
});

describe("picking hours", () => {
	it("adds a task to the hours that were dragged over", async () => {
		await inbox(`- [ ] Buy milk ⏳ ${day(0)}`);
		await obs.planner();
		const from = await obs.hour(day(0), 10);
		await obs.page.drag({ x: from.x, y: from.y + 4 }, { x: from.x, y: from.y + 2 * HOUR - 4 });
		await expect.poll(() => obs.page.text(el(".reps-qa-date"))).toContain("10:00–12:00");
		await obs.page.type("Revise chapter 7");
		await obs.page.press("Enter");
		await expect.poll(() => obs.lines("Revise")).toEqual([`- [ ] 10:00 - 12:00 Revise chapter 7 ⏳ ${day(0)}`]);
	});

	it("stops with Esc", async () => {
		await obs.planner();
		const from = await obs.hour(day(0), 14);
		await obs.page.drag(from, { x: from.x, y: from.y + HOUR }, { escape: true });
		expect(await obs.page.count(".reps-slot, .modal")).toBe(0);
	});
});

describe("a task", () => {
	it("is finished with its box", async () => {
		await inbox(`- [ ] 09:00 - 10:00 Report ⏳ ${day(0)}`, `- [ ] Buy milk ⏳ ${day(0)}`);
		await obs.planner();
		await obs.page.click(`${block("Report")}?.querySelector(".reps-check")`);
		await expect.poll(() => obs.lines("Report")).toEqual([`- [x] 09:00 - 10:00 Report ⏳ ${day(0)} ✅ ${day(0)}`]);
		await obs.page.click(`${bar("Buy milk")}?.querySelector(".reps-check")`);
		await expect.poll(() => obs.lines("Buy milk")).toEqual([`- [x] Buy milk ⏳ ${day(0)} ✅ ${day(0)}`]);
	});

	it("is planned and unplanned from its menu, and keeps its deadline", async () => {
		await inbox(`- [ ] Poster 📅 ${day(5)}`);
		await obs.planner();
		const chip = el(".reps-deadlines .reps-bar", "Poster");
		await obs.page.menu(chip, "Tomorrow");
		await expect.poll(() => obs.lines("Poster")).toEqual([`- [ ] Poster 📅 ${day(5)} ⏳ ${day(1)}`]);
		await obs.page.menu(chip, "Remove planned day");
		await expect.poll(() => obs.lines("Poster")).toEqual([`- [ ] Poster 📅 ${day(5)}`]);
	});

	it("is changed in its box", async () => {
		await inbox(`- [ ] Poster ⏳ ${day(0)} 📅 ${day(5)}`);
		await obs.planner();
		await obs.page.click(`${bar("Poster")}?.querySelector(".reps-bar-text")`);
		await obs.page.until(`$(".modal")`);
		await obs.page.fill("Start time", "15:00");
		await obs.page.fill("End time", "16:30");
		await obs.page.fill("Deadline", day(2));
		await obs.page.click(button("Save", ".modal"));
		await expect.poll(() => obs.lines("Poster")).toEqual([`- [ ] 15:00 - 16:30 Poster ⏳ ${day(0)} 📅 ${day(2)}`]);

		await obs.planner("Day", 12);
		await obs.page.click(`${block("Poster")}?.querySelector(".reps-block-title")`);
		await obs.page.click(el(".modal [aria-label='Remove deadline']"));
		await obs.page.click(button("Save", ".modal"));
		await expect.poll(() => obs.lines("Poster")).toEqual([`- [ ] 15:00 - 16:30 Poster ⏳ ${day(0)}`]);
	});

	it("keeps hours over midnight when its text is changed", async () => {
		await inbox(`- [ ] 23:00 - 01:00 Night train ⏳ ${day(0)}`);
		await obs.planner("Day", 24);
		await obs.page.click(`${block("Night train")}?.querySelector(".reps-block-title")`);
		await obs.page.until(`$(".modal")`);
		await obs.page.type("!");
		await obs.page.press("Enter");
		await expect.poll(() => obs.lines("23:00 - 01:00")).toEqual([expect.stringMatching(/!/)]);
		expect(await obs.page.count(".modal")).toBe(0);
	});
});

describe("overdue tasks", () => {
	const old = (count: number) => Array.from({ length: count }, (_, i) => `- [ ] Old ${i} ⏳ ${day(-1 - (i % 9))} 📅 ${day(4)}`);

	it("move to today together, and the deadlines stay", async () => {
		await inbox(...old(3));
		await obs.planner();
		await obs.page.click(button("Move all to today", ".reps-overdue"));
		await expect.poll(() => obs.lines(`⏳ ${day(0)} 📅 ${day(4)}`)).toHaveLength(3);
	});

	it("ask first when there are many", async () => {
		await inbox(...old(25));
		await obs.planner();
		await obs.page.click(button("Move all to today", ".reps-overdue"));
		expect(await obs.lines(`⏳ ${day(0)}`)).toEqual([]);
		await obs.page.click(button("Move 25 tasks?", ".reps-overdue"));
		await expect.poll(() => obs.lines(`⏳ ${day(0)} 📅 ${day(4)}`), { timeout: 10_000 }).toHaveLength(25);
	});
});

describe("a window of its own", () => {
	it("moves tasks and adds new ones", async () => {
		await inbox(`- [ ] 09:00 - 10:00 Report ⏳ ${day(0)}`);
		await obs.planner();
		const page = await obs.popout();
		await page.click(button("Day", ".reps-planner"));
		await page.js(`$(".reps-timeline").scrollTop = ${8 * HOUR}`);
		const { left, top } = await page.rect(block("Report"));
		await page.drag({ x: left + 200, y: top + 20 }, { x: left + 200, y: top + 20 + HOUR });
		await expect.poll(() => obs.lines("Report")).toEqual([`- [ ] 10:00 - 11:00 Report ⏳ ${day(0)}`]);

		// A real click gives the window the focus, and Obsidian opens boxes in the window that has it.
		await page.js(`window.dispatchEvent(new Event("focus"))`);
		await page.click(`${block("Report")}?.querySelector(".reps-block-title")`);
		await page.until(`$(".modal")`);
		await page.press("Escape");
		await page.until(`!$(".modal")`);
	});
});
