import { describe, expect, it } from "vitest";
import { button, changeData, day, el, useObsidian, wait } from "./app";

const obs = useObsidian();
const DAY = 86_400_000;

/** Moves the clock in Obsidian by some days, and comes back to its window. */
async function daysLater(count: number): Promise<void> {
	await obs.page.js(`window.realDate ??= Date; window.ahead = ${count * DAY};
		window.Date = class extends realDate { constructor(...a) { if (a.length) super(...a); else super(realDate.now() + ahead); } static now() { return realDate.now() + ahead; } };
		document.dispatchEvent(new Event("visibilitychange"))`);
	await wait(400);
}
const realTime = () => obs.page.js(`if (window.realDate) window.Date = realDate; document.dispatchEvent(new Event("visibilitychange"))`);

describe("the planner after midnight", () => {
	const columns = () => obs.page.js(`return $$(".reps-tl-day").map((d) => d.dataset.day)`);

	it.each(["Day", "3 days"] as const)("moves on to the new day in %s", async (view) => {
		await obs.notes({ "Inbox.md": `- [ ] Buy milk ⏳ ${day(0)}\n` });
		await obs.planner(view);
		const before = await columns();
		expect(before).toContain(day(0));
		try {
			await daysLater(1);
			expect(await columns()).toEqual(before.map((_: string, i: number) => day(i + 1)));
		} finally {
			await realTime();
		}
	});

	it("moves on to the new week in Week", async () => {
		await obs.planner("Week");
		try {
			await daysLater(9);
			expect(await columns()).toContain(day(9));
		} finally {
			await realTime();
		}
	});

	it("stays on a day that was picked", async () => {
		await obs.planner();
		await obs.page.click(el(".reps-planner [aria-label='Next']"));
		expect(await columns()).toEqual([day(1)]);
		try {
			await daysLater(5);
			expect(await columns()).toEqual([day(1)]);
		} finally {
			await realTime();
		}
	});
});

describe("habits", () => {
	const at = (which: string) => obs.page.js(`return $$(".reps-hb-day").findIndex((d) => d.classList.contains("${which}"))`);

	it("count up to their goal, and undo", async () => {
		await obs.notes({ "Habits/Drink.md": "---\nrepeat: daily\ngoal: 2\n---\n" });
		await obs.command("open-habits");
		await obs.page.click(el(".reps-hb-list [aria-label='Add one to Drink']"));
		await expect.poll(() => obs.read("Habits/Drink.md")).toContain(`- ${day(0)} 1`);
		await obs.page.click(el(".reps-hb-list [aria-label='Add one to Drink']"));
		await expect.poll(() => obs.page.count(".reps-hb-list [aria-label='Undo Drink']")).toBe(1);
	});

	it("keep their rules when the note is renamed", async () => {
		await obs.notes({ "Habits/Water.md": "---\nrepeat: mon, wed\ngoal: 8\nicon: 💧\n---\n" });
		const habits = () => obs.page.js("return reps.habits.all().map((h) => [h.name, h.rules, h.icon])");
		await expect.poll(async () => (await habits()).length).toBe(1);
		const [[, rules]] = await habits();
		await obs.page.js(`await app.fileManager.renameFile(app.vault.getAbstractFileByPath("Habits/Water.md"), "Habits/Drink.md")`);
		await expect.poll(habits).toEqual([["Drink", rules, "💧"]]);
	});

	it("stay on a day that was picked, and move on at midnight when they show today", async () => {
		await obs.notes({ "Habits/Stretch.md": "---\nrepeat: daily\n---\n" });
		await obs.command("open-habits");
		const today = await at("is-today");
		// Monday and Sunday are at the ends of the week, so pick a neighbour that is there.
		const picked = today > 0 ? today - 1 : today + 1;
		await obs.page.click(`$$(".reps-hb-day")[${picked}]`);
		try {
			await daysLater(0);
			expect(await at("is-selected")).toBe(picked);
			await obs.page.click(el(".reps-hb-today"));
			await daysLater(1);
			expect(await at("is-selected")).toBe(await at("is-today"));
			expect(await at("is-today")).toBe((today + 1) % 7);
		} finally {
			await realTime();
		}
	});
});

describe("the focus timer", () => {
	const session = () => obs.page.js("return reps.focus.session?.mode ?? null");

	it("opens and starts from links, and a running session goes on", async () => {
		await obs.link("reps-focus", { start: "stopwatch" });
		await expect.poll(session).toBe("stopwatch");
		await obs.link("reps-focus", { start: "pomo" });
		expect(await session()).toBe("stopwatch");
		await obs.command("stop-focus");
		await expect.poll(session).toBeNull();
		await obs.link("reps-focus", { start: "something else" });
		expect(await session()).toBeNull();
	});

	it("logs a session once, also when a second device logs it too", async () => {
		await obs.notes({ "Focus log.md": "" });
		const record = `- ${day(0)} 08:00 - 08:25 🍅 25m Read`;
		await obs.page.js(`for (let i = 0; i < 2; i++) await reps.appendFocusRecord(${JSON.stringify(record)})`);
		expect(await obs.read("Focus log.md")).toBe(`${record}\n`);
	});

	it("logs a session that ended while Obsidian was closed", async () => {
		const earlier = `- ${day(-1)} 08:00 - 08:25 🍅 25m Earlier`;
		await obs.notes({ "Focus log.md": `${earlier}\n` });
		await obs.restart(async (pluginFolder) => {
			const startedAt = Date.now() - 45 * 60_000;
			await changeData(pluginFolder, {
				focusSession: { mode: "pomo", phase: "focus", task: { text: "Closed meanwhile" }, startedAt, elapsed: 0, resumedAt: startedAt, length: 25 * 60_000, streak: 0 },
			});
		});
		await expect.poll(() => obs.lines("🍅 25m", "Focus log.md"), { timeout: 10_000 }).toEqual([earlier, expect.stringContaining("Closed meanwhile")]);
		await obs.command("stop-focus");
	}, 60_000);
});

describe("settings", () => {
	it("are read again when another program changes them", async () => {
		const weekStart = () => obs.page.js("return reps.settings.weekStart");
		expect(await weekStart()).toBe(1);
		await obs.writeSettings({ weekStart: 0 });
		await expect.poll(weekStart, { timeout: 8000 }).toBe(0);
		await obs.planner("Week");
		expect(await obs.page.js(`return new Date($(".reps-tl-day").dataset.day + "T00:00").getDay()`)).toBe(0);
	});
});

describe("turning Reps off and on", () => {
	it("draws the open views again", async () => {
		await obs.notes({ "Inbox.md": `- [ ] 09:00 - 10:00 Report ⏳ ${day(0)}\n` });
		await obs.planner();
		await obs.page.js(`await app.plugins.disablePlugin("reps"); await app.plugins.enablePlugin("reps")`);
		await expect.poll(() => obs.page.count(".reps-planner .reps-block")).toBe(1);
		await obs.page.click(button("Month", ".reps-planner"));
		await expect.poll(() => obs.page.text(el(".reps-body"))).toContain("Report");
	});
});
