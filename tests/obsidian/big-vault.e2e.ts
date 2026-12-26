import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { day, el, useObsidian } from "./app";

const NOTES = 1000;
const TASKS = 3;

/** Notes with links and tasks, most of them long overdue. */
const obs = useObsidian(async (vault) => {
	await mkdir(path.join(vault, "Big"));
	const words = Array.from({ length: 30 }, (_, i) => `Some text ${i} about [[Note ${i}]].`).join("\n");
	for (let i = 0; i < NOTES; i++) {
		const tasks = Array.from({ length: TASKS }, (_, k) => `- [ ] Task ${i}-${k} #tag${i % 40} ⏳ ${day(((i * TASKS + k) % 730) - 600)}`);
		await writeFile(path.join(vault, "Big", `Note ${i}.md`), `# Note ${i}\n\n${words}\n\n${tasks.join("\n")}\n`);
	}
});

describe("a big vault", () => {
	it("is read, and every view is drawn quickly", async () => {
		await obs.page.until(`reps.store.all().length === ${NOTES * TASKS}`, 60);
		await obs.planner();
		expect(await obs.page.count(".reps-overdue-list .reps-bar")).toBe(100);
		expect(await obs.page.text(el(".reps-overdue-more"))).toMatch(/^\+\d+ more$/);

		const times: Record<string, number> = await obs.page.js(`const { view } = app.workspace.getLeavesOfType("reps-planner")[0], times = {};
			for (const mode of ["day", "3day", "week", "month", "year", "5year"]) {
				view.mode = mode;
				const each = [];
				for (let i = 0; i < 7; i++) { const t = performance.now(); view.refresh(); void view.contentEl.offsetHeight; each.push(performance.now() - t); }
				times[mode] = Math.round(each.sort((a, b) => a - b)[3]);
			}
			return times`);
		console.log("Milliseconds to draw:", times);
		// Far above what a slow computer needs, and below what it took with every overdue task drawn.
		for (const [mode, ms] of Object.entries(times)) expect(ms, mode).toBeLessThan(200);
	}, 90_000);
});
