// Obsidian's phone mode on a computer. It has the phone's layout and touches,
// but it isn't a phone: check big changes on a real one too.
import { beforeAll, describe, expect, it } from "vitest";
import { block, button, day, el, useObsidian } from "./app";

const obs = useObsidian();
beforeAll(() => obs.phone(390, 844));

const view = (name: string) => obs.page.tap(button(name, ".reps-planner .reps-seg"));

describe("on a phone", () => {
	it("fits every view in the screen", async () => {
		await obs.notes({ "Inbox.md": `- [ ] 09:00 - 11:00 Write a long report about statistics #study ⏫ ⏳ ${day(0)} 📅 ${day(3)}\n` });
		await obs.planner();
		for (const name of ["Day", "3 days", "Week", "Month", "Year"]) {
			await view(name);
			expect(await obs.page.js(`const p = $(".reps-planner"); return p.scrollWidth - p.clientWidth`), name).toBeLessThanOrEqual(0);
		}
	});

	it("opens a task with a tap, and closes it with × or a tap outside", async () => {
		const line = `- [ ] 09:00 - 11:00 Report ⏳ ${day(0)} 📅 ${day(3)}`;
		await obs.notes({ "Inbox.md": `${line}\n` });
		await obs.planner();
		await obs.page.tap(block("Report"));
		await obs.page.until(`$(".modal")`);
		expect(await obs.page.js(`const c = $(".modal-content"); return c.scrollWidth - c.clientWidth`)).toBeLessThanOrEqual(0);
		const { left, top, width } = await obs.page.rect(el(".modal"));
		await obs.page.tap({ x: left + width - 32, y: top + 28 });
		await obs.page.until(`!$(".modal")`);
		await obs.page.tap(block("Report"));
		await obs.page.until(`$(".modal")`);
		await obs.page.tap({ x: 195, y: 760 });
		await obs.page.until(`!$(".modal")`);
		expect(await obs.read("Inbox.md")).toBe(`${line}\n`);
	});

	it("has the timer and habits in the planner's header", async () => {
		await obs.notes({ "Habits/Stretch.md": "---\nrepeat: daily\n---\n" });
		await obs.planner();
		const action = (label: string) => `$$(".view-action").find((a) => a.getAttribute("aria-label") === "${label}" && a.getClientRects().length)`;
		await obs.page.tap(action("Open habits"));
		await obs.page.until(`$$(".reps-hb-list").some((e) => e.isShown())`);
		await obs.planner();
		await obs.page.tap(action("Open focus timer"));
		await obs.page.until(`$$(".reps-ring").some((e) => e.isShown())`);
	});

	it("keeps the row of habits where it was when one is ticked", async () => {
		await obs.notes(Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`Habits/Habit number ${i}.md`, "---\nrepeat: daily\n---\n"])));
		await obs.planner();
		const row = `$(".reps-habit-chips")`;
		await obs.page.until(`${row}?.scrollWidth > 900`);
		const before = await obs.page.js(`${row}.scrollLeft = 400; await wait(200); return ${row}.scrollLeft`);
		expect(before).toBeGreaterThan(300);
		// One that is already on the screen, so nothing has to scroll to it.
		const check = await obs.page.js(`const r = ${row}.getBoundingClientRect();
			const b = $$(".reps-habit-chips [aria-label^='Done']").map((c) => c.getBoundingClientRect()).find((b) => b.left > r.left + 10 && b.right < r.right - 10);
			return { x: b.left + b.width / 2, y: b.top + b.height / 2 }`);
		await obs.page.tap(check);
		await expect.poll(() => obs.page.count(".reps-habit-chip.is-complete")).toBe(1);
		expect(await obs.page.js(`return ${row}.scrollLeft`)).toBeCloseTo(before, 0);
	});
});
