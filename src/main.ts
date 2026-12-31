import { FileView, type ItemView, Notice, Platform, Plugin, TFile, type WorkspaceLeaf } from "obsidian";
import { FocusController } from "./focus/controller";
import { type FocusSession, type FocusTask, formatClock, elapsedMs, isRunning, isWaiting, remainingMs } from "./focus/session";
import { FOCUS_VIEW, FocusView } from "./focus/view";
import { HabitStore } from "./habits/store";
import { HABITS_VIEW, HabitsView } from "./habits/view";
import { appendLine, appendToInbox, inboxFilePath, notePath } from "./inbox";
import { QuickAddModal } from "./modal";
import { type TaskDefaults, formatTask, parseTask, tasksToAdd, toISODate } from "./parser";
import { type ColorScheme, DEFAULT_SETTINGS, RepsSettingTab, type RepsSettings } from "./settings";
import { SortInboxModal } from "./sort-modal";
import { TaskStore } from "./tasks/store";
import { PLANNER_VIEW, PlannerView } from "./view/planner";

export default class RepsPlugin extends Plugin {
	settings: RepsSettings = { ...DEFAULT_SETTINGS };
	store!: TaskStore;
	focus!: FocusController;
	habits!: HabitStore;
	private savedFocus: unknown;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.applyColorScheme();
		this.registerEvent(this.app.workspace.on("window-open", (_, win) => markColorScheme(win.document, this.settings.colorScheme)));
		this.register(() => this.applyColorScheme("obsidian"));

		this.store = new TaskStore(this.app, () => this.settings.taskTag);
		this.registerView(PLANNER_VIEW, (leaf) => new PlannerView(leaf, this));

		this.focus = new FocusController(this);
		this.registerView(FOCUS_VIEW, (leaf) => new FocusView(leaf, this));
		this.focus.restore(this.savedFocus);
		this.registerInterval(window.setInterval(() => void this.focus.tick(), 1000));
		this.setupFocusStatus();

		this.habits = new HabitStore(this.app, () => this.settings.habitsFolder);
		this.registerView(HABITS_VIEW, (leaf) => new HabitsView(leaf, this));

		this.app.workspace.onLayoutReady(() => {
			void this.store.rebuild();
			void this.habits.rebuild();
		});
		this.registerEvent(
			this.app.metadataCache.on("changed", (file) => {
				void this.store.indexFile(file);
				void this.habits.index(file);
			}),
		);
		this.registerEvent(
			this.app.vault.on("delete", (file) => {
				this.store.remove(file);
				this.habits.remove(file.path);
			}),
		);
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				this.store.remove(oldPath);
				this.habits.remove(oldPath);
				if (!(file instanceof TFile) || file.extension !== "md") return;
				// Obsidian moves what it knows about a note to the new path right after this event.
				window.setTimeout(() => {
					void this.store.indexFile(file);
					void this.habits.index(file);
				}, 0);
			}),
		);

		this.addCommand({
			id: "open-planner",
			name: "Open planner",
			callback: () => void this.openPlanner(),
		});

		this.addCommand({
			id: "add-task",
			name: "Add task",
			callback: () => this.openQuickAdd(),
		});

		this.addCommand({
			id: "plan-note",
			name: "Plan this note",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveViewOfType(FileView)?.file;
				if (!file) return false;
				if (!checking) this.planNote(file);
				return true;
			},
		});
		// The same in a note's own menu, which is easier to reach on a phone.
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => {
				if (!(file instanceof TFile)) return;
				menu.addItem((item) =>
					item
						.setSection("action")
						.setTitle("Plan this note")
						.setIcon("calendar-plus")
						.onClick(() => this.planNote(file)),
				);
			}),
		);

		this.addCommand({
			id: "open-habits",
			name: "Open habits",
			callback: () => void this.openHabits(),
		});

		this.addCommand({
			id: "new-habit",
			name: "New habit",
			callback: async () => (await this.openHabits())?.newHabit(),
		});

		this.addCommand({
			id: "open-focus",
			name: "Open focus timer",
			callback: () => void this.openFocus(),
		});

		this.addCommand({
			id: "toggle-focus",
			name: "Start, pause or resume focus",
			callback: () => void this.focus.toggle(),
		});

		this.addCommand({
			id: "stop-focus",
			name: "End focus session",
			checkCallback: (checking) => {
				if (!this.focus.session) return false;
				if (!checking) void this.focus.stop();
				return true;
			},
		});

		this.addCommand({
			id: "sort-inbox",
			name: "Sort inbox",
			callback: () => this.openSortInbox(),
		});

		this.addCommand({
			id: "open-inbox",
			name: "Open inbox",
			callback: () => void this.openInbox(),
		});

		this.addRibbonIcon("calendar-days", "Open planner", () => void this.openPlanner());
		this.addRibbonIcon("list-plus", "Add task", () => this.openQuickAdd());
		this.addRibbonIcon("target", "Open habits", () => void this.openHabits());
		this.addRibbonIcon("timer", "Open focus timer", () => void this.openFocus());

		// obsidian://reps-add?text=... adds straight away; without text it opens the box.
		this.registerObsidianProtocolHandler("reps-add", async (params) => {
			const text = params.text?.trim() ?? "";
			try {
				if (text) return await this.addTask(text);
			} catch (error) {
				new Notice(error instanceof Error ? error.message : String(error));
			}
			this.openQuickAdd(text);
		});

		// obsidian://reps-planner, reps-habits and reps-focus open a view, e.g. from the Home Screen of a phone.
		const openFrom = (action: string, open: (params: Record<string, string>) => Promise<unknown>) =>
			this.registerObsidianProtocolHandler(action, (params) => {
				this.app.workspace.onLayoutReady(() => void open(params));
			});
		openFrom("reps-planner", () => this.openPlanner());
		openFrom("reps-habits", () => this.openHabits());
		// ?start=pomo or ?start=stopwatch starts it too, unless a session is already going.
		openFrom("reps-focus", async ({ start }) => {
			if ((start === "pomo" || start === "stopwatch") && !this.focus.session) await this.focus.start(start);
			await this.openFocus();
		});

		this.addSettingTab(new RepsSettingTab(this.app, this));
	}

	/** The timer button in a view's header. Phones have no status bar, so there it shows the time as well. */
	addFocusAction(view: ItemView): void {
		const button = view.addAction("timer", "Open focus timer", () => void this.openFocus());
		button.addClass("reps-focus-action");
		const time = button.createSpan("reps-focus-action-time");
		const update = () => {
			const { session } = this.focus;
			button.toggleClass("is-active", session !== undefined);
			button.toggleClass("has-time", session !== undefined && Platform.isPhone);
			time.setText(session && Platform.isPhone ? sessionTime(session) : "");
		};
		view.registerEvent(this.focus.on("tick", update));
		view.registerEvent(this.focus.on("changed", update));
		update();
	}

	/** Side panels cover the whole view on a phone, so they make way for it. */
	private async showLeaf(leaf: WorkspaceLeaf): Promise<void> {
		const { workspace } = this.app;
		if (Platform.isPhone) {
			workspace.leftSplit.collapse();
			workspace.rightSplit.collapse();
		}
		await workspace.revealLeaf(leaf);
		// Revealing alone leaves the note behind it as the one that commands work on.
		workspace.setActiveLeaf(leaf, { focus: true });
	}

	async openPlanner(): Promise<void> {
		const { workspace } = this.app;
		const leaf = workspace.getLeavesOfType(PLANNER_VIEW)[0] ?? workspace.getLeaf("tab");
		if (leaf.view.getViewType() !== PLANNER_VIEW) {
			await leaf.setViewState({ type: PLANNER_VIEW, active: true });
		}
		await this.showLeaf(leaf);
	}

	/** Opens the habits view, showing one habit when `path` is given. */
	async openHabits(path?: string): Promise<HabitsView | undefined> {
		const { workspace } = this.app;
		const leaf = workspace.getLeavesOfType(HABITS_VIEW)[0] ?? workspace.getLeaf("tab");
		if (leaf.view.getViewType() !== HABITS_VIEW) await leaf.setViewState({ type: HABITS_VIEW, active: true });
		await this.showLeaf(leaf);
		const view = leaf.view instanceof HabitsView ? leaf.view : undefined;
		if (view && path) view.select(path);
		return view;
	}

	async openFocus(): Promise<FocusView | undefined> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(FOCUS_VIEW)[0];
		if (!leaf) {
			leaf = workspace.getRightLeaf(false) ?? workspace.getLeaf("tab");
			await leaf.setViewState({ type: FOCUS_VIEW, active: true });
		}
		await workspace.revealLeaf(leaf);
		return leaf.view instanceof FocusView ? leaf.view : undefined;
	}

	/** Starts a pomo on a task right away, as from the planner. */
	async startFocusOn(task: FocusTask): Promise<void> {
		await this.focus.start("pomo", task);
		await this.openFocus();
	}

	focusLogFile(): string {
		return notePath(this.settings.focusLogPath, "Focus log.md");
	}

	async appendFocusRecord(line: string): Promise<void> {
		// Synced settings can carry a session to a second device, which then finishes it as well.
		await appendLine(this.app, this.focusLogFile(), line, true);
	}

	/** Desktop status bar: time left, or time so far on the stopwatch. Phones have no status bar. */
	private setupFocusStatus(): void {
		const item = this.addStatusBarItem();
		item.addClass("reps-focus-status", "mod-clickable");
		item.addEventListener("click", () => void this.openFocus());
		const update = () => {
			const session = this.focus.session;
			item.toggle(session !== undefined);
			if (!session) return;
			const icon = !isRunning(session) && !isWaiting(session) ? "⏸" : session.phase === "focus" ? "🍅" : "☕";
			const next = session.phase === "focus" ? "Focus next" : "Break next";
			const time = isWaiting(session) ? next : sessionTime(session);
			item.setText(`${session.mode === "stopwatch" ? "⏱" : icon} ${time}`);
		};
		this.registerEvent(this.focus.on("tick", update));
		this.registerEvent(this.focus.on("changed", update));
		update();
	}

	/** Marks each window with the color scheme chosen for Reps. The styles do the rest. */
	applyColorScheme(scheme = this.settings.colorScheme): void {
		markColorScheme(document, scheme);
		this.app.workspace.iterateAllLeaves((leaf) => markColorScheme(leaf.view.containerEl.ownerDocument, scheme));
	}

	refreshPlanners(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(PLANNER_VIEW)) {
			if (leaf.view instanceof PlannerView) leaf.view.refresh();
		}
	}

	/** Opens the quick add box. Tasks whose text has no date get `defaults`. */
	openQuickAdd(initialText = "", defaults: TaskDefaults = {}, onClosed?: (added: boolean) => void): void {
		const inbox = inboxFilePath(this.settings.inboxPath);
		const name = inbox.slice(inbox.lastIndexOf("/") + 1).replace(/\.md$/i, "");
		const submit = (text: string, chosen: TaskDefaults) => this.addTask(text, chosen);
		new QuickAddModal(this.app, initialText, defaults, name, submit, onClosed).open();
	}

	/** Opens the quick add box with a link to a note, so the task shows up in the note's backlinks. */
	planNote(file: TFile): void {
		const inbox = inboxFilePath(this.settings.inboxPath);
		// Links to files like PDFs come as embeds.
		const link = this.app.fileManager.generateMarkdownLink(file, inbox).replace(/^!/, "");
		this.openQuickAdd(`${link} `);
	}

	/** Throws when the task can't be added, so that its text isn't lost. */
	async addTask(text: string, defaults: TaskDefaults = {}): Promise<void> {
		const now = new Date();
		const task = parseTask(text, now);
		if (!task.description) throw new Error("Nothing to add: the task is empty.");

		const options = {
			taskTag: this.settings.taskTag,
			created: this.settings.addCreatedDate ? toISODate(now) : undefined,
		};
		const lines = tasksToAdd(task, defaults).map((each) => formatTask(each, options));

		try {
			const file = await appendToInbox(this.app, this.settings.inboxPath, lines.join("\n"));
			new Notice(lines.length > 1 ? `Added ${lines.length} tasks to ${file.basename}` : `Added to ${file.basename}`);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			throw new Error(`Couldn't add the task: ${message}`);
		}
	}

	/** Goes through the inbox tasks without a day, one at a time. */
	openSortInbox(): void {
		new SortInboxModal(this.app, this.store, inboxFilePath(this.settings.inboxPath), this.settings.taskTag).open();
	}

	async openInbox(): Promise<void> {
		const path = inboxFilePath(this.settings.inboxPath);
		await this.app.workspace.openLinkText(path, "", false);
	}

	/** The settings were changed by sync. */
	async onExternalSettingsChange(): Promise<void> {
		await this.loadSettings();
		this.applyColorScheme();
		await Promise.all([this.store.rebuild(), this.habits.rebuild()]);
		this.refreshPlanners();
	}

	async loadSettings(): Promise<void> {
		const { focusSession, ...settings } = ((await this.loadData()) ?? {}) as Record<string, unknown>;
		this.settings = { ...DEFAULT_SETTINGS, ...(settings as Partial<RepsSettings>) };
		this.savedFocus = focusSession;
	}

	/** Saves the settings and the running focus session, so a reload picks it up. */
	async saveSettings(): Promise<void> {
		await this.saveData({ ...this.settings, focusSession: this.focus?.session });
	}
}

function markColorScheme({ body }: Document, scheme: ColorScheme): void {
	body.toggleClass("reps-light", scheme === "light");
	body.toggleClass("reps-dark", scheme === "dark");
}

/** The time left, or the time so far on the stopwatch. */
function sessionTime(session: FocusSession): string {
	const now = Date.now();
	return formatClock(session.mode === "pomo" ? remainingMs(session, now) : elapsedMs(session, now));
}
