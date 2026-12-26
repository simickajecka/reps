import { TFile } from "obsidian";
import { PlannerView } from "../../src/view/planner";
import { QuickAddModal } from "../../src/modal";
import { FocusController } from "../../src/focus/controller";
import { FocusView } from "../../src/focus/view";
import { HabitStore } from "../../src/habits/store";
import { HabitsView } from "../../src/habits/view";
import { formatTask, parseTask, tasksToAdd, type TaskDefaults } from "../../src/parser";
import { DEFAULT_SETTINGS } from "../../src/settings";
import { appendToInbox } from "../../src/inbox";
import { SortInboxModal } from "../../src/sort-modal";
import { TaskStore } from "../../src/tasks/store";
import { addDays, todayISO } from "../../src/dates";

const t = todayISO();
const d = (n: number) => addDays(t, n);
const lines = [
	`- [ ] 09:00 - 11:00 Read GRPO paper #learn ⏫ ⏳ ${d(0)}`,
	`- [ ] 10:00 - 11:30 Stats lecture #study ⏳ ${d(0)}`,
	`- [ ] 13:00 - 14:00 Gym: push 🔽 ⏳ ${d(0)}`,
	`- [ ] 15:00 - 17:00 Feature pipeline #work 🔼 ⏳ ${d(1)} 📅 ${d(6)}`,
	`- [ ] 09:30 - 10:00 Standup #work ⏳ ${d(1)}`,
	`- [ ] 14:00 - 16:30 Exam revision #study ⏫ ⏳ ${d(2)}`,
	`- [ ] 10:00 - 12:00 PPO notes #learn ⏳ ${d(-1)}`,
	`- [ ] Write summary of context rot #learn ⏳ ${d(0)}`,
	`- [ ] Stats homework ch. 4 #study 📅 ${d(3)}`,
	`- [ ] 11:00 Call mom ⏳ ${d(3)}`,
	`- [x] 08:00 - 09:00 Morning review ⏳ ${d(0)} ✅ ${d(0)}`,
	`- [ ] Reward hacking quiz #learn ⏳ ${d(-2)}`,
	`- [ ] 16:00 - 17:00 Gym: legs ⏳ ${d(4)}`,
	`- [ ] 12:00 - 13:00 Read MCP spec #learn 🔼 ⏳ ${d(5)}`,
	`- [ ] Pay rent ⏳ ${d(9)}`,
	`- [ ] 09:00 - 12:00 Stats exam #study ⏫ 📅 ${d(26)}`,
	...["Print notes", "Pack a calculator", "Revise ch. 7 #study"].map((text) => `- [ ] ${text} ⏳ ${d(25)}`),
	...["Outline", "Collect sources"].map((text) => `- [ ] ${text} for the ML project #study ⏳ ${d(40)}`),
	`- [ ] ML project #study ⏫ 📅 ${d(68)}`,
	`- [ ] Dentist ⏳ ${d(110)}`,
	`- [ ] Renew passport ⏳ ${d(171)}`,
	`- [ ] Internship applications #work ⏫ 📅 ${d(290)}`,
	...["Thesis draft", "Book the room"].map((text) => `- [ ] ${text} #study ⏳ ${d(520)}`),
	`- [ ] Hand in thesis #study ⏫ 📅 ${d(560)}`,
	`- [ ] Renew driving licence ⏳ ${d(1290)}`,
	// Without a day, so they wait in the inbox.
	"- [ ] Buy creatine",
	"- [ ] Ask about the thesis topic #study ⏫",
	"- [ ] Cancel the old phone plan",
	"- [ ] Read about vector databases #learn 🔼",
	"- [ ] Plan the trip with friends",
	"\t- [ ] Compare trains",
];

// A tiny in-memory vault with tasks, habit notes and a focus log. ?goals adds goals for next year.
const files = new Map<string, { content: string; fm: Record<string, unknown> }>();
const note = (path: string, fm: Record<string, unknown>, body: string[]) =>
	files.set(path, { fm, content: `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n${body.join("\n")}\n` });
const streak = (n: number, from = 1, extra = "✅") => Array.from({ length: n }, (_, i) => `- ${d(-(from + i))} ${extra}`).reverse();
note("Habits/Gym.md", { repeat: "3 per week", icon: "🏋️", section: "afternoon" }, [`- ${d(-9)} ✅`, `- ${d(-7)} ✅ legs`, `- ${d(-5)} ✅`, `- ${d(-3)} ✅ push, new PR`, `- ${d(-1)} ✅`]);
note("Habits/Read 30 pages.md", { repeat: "every day", goal: 30, unit: "pages", icon: "📚", section: "evening" }, [...streak(6, 1, "30"), `- ${d(0)} 12`]);
note("Habits/Drink water.md", { repeat: "every day", goal: 8, unit: "glasses", icon: "💧", section: "morning" }, [...streak(3), `- ${d(0)} 3`]);
note("Habits/Anki review.md", { repeat: "every day", section: "morning" }, [...streak(12), `- ${d(0)} ✅ 140 cards`]);
note("Habits/Stretch.md", { repeat: "mon, wed, fri" }, [`- ${d(-2)} ✅`]);
note("Habits/Leetcode.md", { repeat: "every 2 days", icon: "🧩" }, [`- ${d(-4)} ✅`, `- ${d(-2)} ✅ two pointers`]);
const log = [
	`- ${d(-6)} 09:00 - 10:00 ⏱ 60m #learn`, `- ${d(-5)} 10:00 - 10:25 🍅 25m stats #study`, `- ${d(-4)} 20:00 - 21:30 ⏱ 90m PPO notes #learn`,
	`- ${d(-3)} 09:00 - 09:25 🍅 25m exam #study`, `- ${d(-3)} 09:30 - 09:55 🍅 25m exam #study`, `- ${d(-2)} 14:00 - 14:50 ⏱ 50m feature pipeline #work`,
	`- ${d(-1)} 10:00 - 10:25 🍅 25m GRPO #learn`, `- ${d(0)} 08:10 - 08:35 🍅 25m Read GRPO paper #learn`, `- ${d(0)} 08:40 - 09:05 🍅 25m Read GRPO paper #learn`,
];
files.set("Focus log.md", { fm: {}, content: log.join("\n") + "\n" });
files.set("Later.md", { fm: {}, content: "- [ ] Learn to cook ramen\n- [ ] Try the climbing gym #gym\n" });
files.set("Inbox.md", { fm: {}, content: lines.join("\n") + "\n" });
const q = new URLSearchParams(location.search);
const nextYear = Number(t.slice(0, 4)) + 1;
if (q.has("goals")) {
	files.set(`Years/${nextYear}.md`, {
		fm: {},
		content: [
			`- [ ] Finish the ML study guide #learn 📅 ${nextYear}-03-31`,
			`- [ ] Valuation model in use #work 📅 ${nextYear}-06-30`,
			`- [ ] Run a half marathon #running 📅 ${nextYear}-10-17`,
		].join("\n") + "\n",
	});
}

const handlers: Record<string, Function[]> = {};
const app: any = {
	workspace: { requestSaveLayout() {}, onLayoutReady: (fn: () => void) => fn(), getLeavesOfType: () => [], openLinkText() {}, getLeaf: () => ({ openFile() {} }) },
	vault: {
		on: (name: string, fn: Function) => ((handlers[name] ??= []).push(fn), {}),
		getAbstractFileByPath: (p: string) => (files.has(p) ? new TFile(p) : null),
		getMarkdownFiles: () => Array.from(files.keys()).map((p) => new TFile(p)),
		read: async (f: TFile) => files.get(f.path)!.content,
		cachedRead: async (f: TFile) => files.get(f.path)!.content,
		process: async (f: TFile, fn: (s: string) => string) => {
			const entry = files.get(f.path)!;
			entry.content = fn(entry.content);
			(window as any).__lastWrite = [f.path, entry.content];
			await indexed(f);
		},
		createFolder: async () => {},
		create: async (path: string, content: string) => {
			files.set(path, { fm: {}, content });
			await indexed(new TFile(path));
			return new TFile(path);
		},
	},
	metadataCache: {
		getFileCache: (f: TFile) => {
			const { fm, content } = files.get(f.path)!;
			const listItems = content.split("\n").flatMap((text, line) => {
				const task = /^\s*[-*+] \[(.)\]/.exec(text)?.[1];
				return task === undefined ? [] : [{ task, position: { start: { line } } }];
			});
			return { frontmatter: fm, listItems };
		},
	},
};
const indexed = (f: TFile) => Promise.all([plugin.habits.index(f), plugin.store.indexFile(f)]);

(window as any).__adds = [];
const plugin: any = {
	settings: { ...DEFAULT_SETTINGS, defaultView: q.get("mode") ?? "week", focusMinutes: Number(q.get("focus") ?? 25) },
	store: new TaskStore(app, () => ""),
	openQuickAdd: (text: string, defaults: TaskDefaults, onClosed?: (added: boolean) => void) => {
		const add = async (typed: string, chosen: TaskDefaults) => {
			for (const task of tasksToAdd(parseTask(typed), chosen)) {
				const raw = formatTask(task);
				(window as any).__adds.push(raw);
				await appendToInbox(app, "Inbox.md", raw);
			}
		};
		new QuickAddModal(app, text, defaults, "Inbox", add, onClosed).open();
	},
	openSortInbox: () => new SortInboxModal(app, plugin.store, "Inbox.md", "").open(),
	saveSettings: async () => {},
	focusLogFile: () => "Focus log.md",
	appendFocusRecord: async (line: string) => {
		files.get("Focus log.md")!.content += line + "\n";
		for (const fn of handlers.modify ?? []) fn(new TFile("Focus log.md"));
	},
	startFocusOn: async (task: unknown) => (window as any).__adds.push(["focus", task]),
	openHabits: async () => {},
	addFocusAction: () => {},
	refreshPlanners() {},
};
plugin.habits = new HabitStore(app, () => plugin.settings.habitsFolder);
plugin.focus = new FocusController(plugin);
(window as any).__plugin = plugin;
(window as any).__files = files;
setInterval(() => void plugin.focus.tick(), 1000);

const stage = document.getElementById("stage")!;
function mount(view: any, type: string) {
	const leaf = document.createElement("div");
	leaf.className = "workspace-leaf-content";
	leaf.dataset.type = type;
	leaf.append(view.contentEl);
	stage.append(leaf);
	new ResizeObserver(() => view.onResize()).observe(leaf);
}

void Promise.all([plugin.habits.rebuild(), plugin.store.rebuild()]).then(() => {
	const which = q.get("view") ?? "planner";
	if (q.get("modal")) {
		const modal = new QuickAddModal(app, q.get("modal") ?? "", { date: t, startTime: "10:00", endTime: "12:00" }, "Inbox", async () => {});
		modal.open();
	} else if (which === "focus") {
		const view = new FocusView({ app } as any, plugin);
		mount(view, "reps-focus");
		void view.onOpen();
	} else if (which === "habits") {
		const view = new HabitsView({ app } as any, plugin);
		mount(view, "reps-habits");
		void view.onOpen();
		if (q.get("select")) view.select(`Habits/${q.get("select")}.md`);
	} else {
		const view = new PlannerView({ app } as any, plugin);
		mount(view, "reps-planner");
		(view as any).weekLayout = q.get("layout") ?? "timeline";
		void view.onOpen();
	}
});
