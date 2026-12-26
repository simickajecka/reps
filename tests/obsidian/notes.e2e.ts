import { describe, expect, it } from "vitest";
import { bar, block, button, day, el, useObsidian, wait } from "./app";

const obs = useObsidian();
const tick = (task: string) => obs.page.click(`${task}?.querySelector(".reps-check")`);
/** The tasks in the planner, by their first line. */
const shown = () => obs.page.js(`return $$(".reps-body .reps-block, .reps-body .reps-bar").map((b) => b.innerText.split("\\n")[0]).sort()`);

describe("line endings", () => {
	it("ticks a task it added to a note from Windows, and keeps the note's line endings", async () => {
		await obs.notes({ "Inbox.md": `# Tasks\r\n- [ ] From Windows ⏳ ${day(0)}\r\n` });
		await obs.planner();
		await obs.link("reps-add", { text: "Added here today" });
		await tick(bar("Added here"));
		await expect.poll(() => obs.read("Inbox.md")).toBe(
			`# Tasks\r\n- [ ] From Windows ⏳ ${day(0)}\r\n- [x] Added here ⏳ ${day(0)} ✅ ${day(0)}\r\n`,
		);
	});

	it("ticks tasks in a note that has both kinds", async () => {
		await obs.notes({ "Inbox.md": `- [ ] First ⏳ ${day(0)}\r\n- [ ] Second ⏳ ${day(0)}\n` });
		await obs.planner();
		await tick(bar("Second"));
		await expect.poll(() => obs.lines("Second")).toEqual([`- [x] Second ⏳ ${day(0)} ✅ ${day(0)}`]);
	});
});

describe("notes that change", () => {
	it("keeps the tasks when a note or its folder is renamed, and drops them with the note", async () => {
		await obs.notes({ "Uni/Course.md": `- [ ] From the course ⏳ ${day(0)}\n` });
		await obs.planner();
		await obs.page.js(`await app.fileManager.renameFile(app.vault.getAbstractFileByPath("Uni"), "School")`);
		await expect.poll(() => obs.page.js("return reps.store.all().map((r) => r.path)")).toEqual(["School/Course.md"]);
		await obs.page.js(`await app.fileManager.renameFile(app.vault.getAbstractFileByPath("School/Course.md"), "School/Algebra.md")`);
		await expect.poll(() => obs.page.js("return reps.store.all().map((r) => r.path)")).toEqual(["School/Algebra.md"]);
		await wait(200); // The planner redraws right after that.
		await tick(bar("From the course"));
		await expect.poll(() => obs.read("School/Algebra.md")).toContain("- [x] From the course");
		await obs.page.js(`await app.vault.delete(app.vault.getAbstractFileByPath("School"), true)`);
		await expect.poll(shown).toEqual([]);
	});

	it("shows what another program wrote", async () => {
		await obs.notes({ "Inbox.md": `- [ ] Before ⏳ ${day(0)}\n` });
		await obs.planner();
		await obs.writeOutside("Inbox.md", `- [ ] Synced ⏳ ${day(0)}\n`);
		await expect.poll(shown, { timeout: 8000 }).toEqual(["Synced"]);
	});

	it("shows and ticks tasks in callouts", async () => {
		await obs.notes({ "Exam.md": `> [!todo] Exam\n> - [ ] In a callout ⏳ ${day(0)}\n` });
		await obs.planner();
		await tick(bar("In a callout"));
		await expect.poll(() => obs.read("Exam.md")).toBe(`> [!todo] Exam\n> - [x] In a callout ⏳ ${day(0)} ✅ ${day(0)}\n`);
	});
});

describe("repeating tasks", () => {
	const line = `- [ ] 10:00 - 11:00 Water plants 🔁 every week ⏳ ${day(0)}`;

	it("are handed to the Tasks plugin when it's there", async () => {
		await obs.notes({ "Inbox.md": `${line}\n` });
		await obs.planner();
		// Stands in for the documented function of the Tasks plugin, which writes the next one above the finished one.
		await obs.page.js(`app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: { executeToggleTaskDoneCommand: (line) =>
			line.replace("${day(0)}", "${day(7)}") + "\\n" + line.replace("[ ]", "[x]") + " ✅ ${day(0)}" } }`);
		try {
			await tick(block("Water plants"));
			await expect.poll(() => obs.lines("Water plants")).toEqual([
				`- [ ] 10:00 - 11:00 Water plants 🔁 every week ⏳ ${day(7)}`,
				`- [x] 10:00 - 11:00 Water plants 🔁 every week ⏳ ${day(0)} ✅ ${day(0)}`,
			]);
		} finally {
			await obs.page.js(`delete app.plugins.plugins["obsidian-tasks-plugin"]`);
		}
	});

	it("are finished once without it, and Reps says why", async () => {
		await obs.notes({ "Inbox.md": `${line}\n` });
		await obs.planner();
		await tick(block("Water plants"));
		await expect.poll(() => obs.lines("Water plants")).toEqual([`${line.replace("[ ]", "[x]")} ✅ ${day(0)}`]);
		expect((await obs.notices()).join()).toContain("Install the Tasks plugin");
	});
});

describe("adding a task", () => {
	it("reads plain words", async () => {
		await obs.notes({ "Inbox.md": "" });
		await obs.command("add-task");
		await obs.page.type(`write essay tomorrow 10-12 due in 4 days !high #uni`);
		await obs.page.press("Enter");
		await expect.poll(() => obs.read("Inbox.md")).toBe(`- [ ] 10:00 - 12:00 write essay #uni ⏫ ⏳ ${day(1)} 📅 ${day(4)}\n`);
	});

	it("adds it once when Enter is pressed twice", async () => {
		await obs.notes({ "Inbox.md": "" });
		await obs.command("add-task");
		await obs.page.type("Pressed twice today");
		await obs.page.js(`for (let i = 0; i < 2; i++) $(".reps-qa-input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))`);
		await wait(500);
		expect(await obs.lines("Pressed twice")).toHaveLength(1);
	});

	it("keeps the text when it can't be saved", async () => {
		await obs.notes({ "Inbox.md": "" });
		await obs.page.js(`await app.vault.createFolder("Folder.md"); reps.settings.inboxPath = "Folder.md"`);
		try {
			await obs.command("add-task");
			await obs.page.type("Keep me today");
			await obs.page.press("Enter");
			await expect.poll(() => obs.page.text(el(".reps-error"))).toContain("is a folder");
			expect(await obs.page.js(`return $(".reps-qa-input").value`)).toBe("Keep me today");
		} finally {
			await obs.page.js(`reps.settings.inboxPath = "Inbox.md"; await app.vault.delete(app.vault.getAbstractFileByPath("Folder.md"), true)`);
		}
		await obs.page.press("Enter");
		await expect.poll(() => obs.read("Inbox.md")).toBe(`- [ ] Keep me ⏳ ${day(0)}\n`);
	});

	it("links to the open note with Plan this note", async () => {
		await obs.notes({ "Inbox.md": "", "Neural networks.md": "Some text\n" });
		await obs.page.js(`await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath("Neural networks.md"))`);
		await obs.command("plan-note");
		await obs.page.type("tomorrow 10-12");
		await obs.page.press("Enter");
		await expect.poll(() => obs.read("Inbox.md")).toBe(`- [ ] 10:00 - 12:00 [[Neural networks]] ⏳ ${day(1)}\n`);
	});
});

describe("sorting the inbox", () => {
	it("puts tasks on a day or in Later with the keyboard, and takes the last one back", async () => {
		await obs.notes({ "Inbox.md": "- [ ] First\n- [ ] Second\n- [ ] Third\n" });
		await obs.command("sort-inbox");
		for (const key of ["1", "2", "3"]) {
			await obs.page.press(key);
			await wait(300);
		}
		await expect.poll(() => obs.page.text(el(".modal"))).toContain("Inbox sorted");
		expect(await obs.read("Inbox.md")).toBe(`- [ ] First ⏳ ${day(0)}\n- [ ] Second ⏳ ${day(1)}\n`);
		expect(await obs.lines("Third", "Later.md")).toEqual(["- [ ] Third"]);
		await obs.page.click(button("Undo", ".modal"));
		await expect.poll(() => obs.lines("Third")).toEqual(["- [ ] Third"]);
		expect(await obs.lines("Third", "Later.md")).toEqual([]);
	});
});
