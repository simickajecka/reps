import { Notice, Plugin, TFile } from "obsidian";
import { appendToInbox, inboxFilePath } from "./inbox";
import { QuickAddModal } from "./modal";
import { type TaskDefaults, applyDefaults, formatTask, parseTask, toISODate } from "./parser";
import { DEFAULT_SETTINGS, RepsSettingTab, type RepsSettings } from "./settings";
import { TaskStore } from "./tasks/store";
import { PLANNER_VIEW, PlannerView } from "./view/planner";

export default class RepsPlugin extends Plugin {
	settings: RepsSettings = { ...DEFAULT_SETTINGS };
	store!: TaskStore;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.store = new TaskStore(this.app, () => this.settings.taskTag);
		this.registerView(PLANNER_VIEW, (leaf) => new PlannerView(leaf, this));

		this.app.workspace.onLayoutReady(() => void this.store.rebuild());
		this.registerEvent(this.app.metadataCache.on("changed", (file) => void this.store.indexFile(file)));
		this.registerEvent(this.app.vault.on("delete", (file) => this.store.remove(file)));
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				this.store.remove(oldPath);
				if (file instanceof TFile && file.extension === "md") void this.store.indexFile(file);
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
			id: "open-inbox",
			name: "Open inbox",
			callback: () => void this.openInbox(),
		});

		this.addRibbonIcon("calendar-days", "Open planner", () => void this.openPlanner());
		this.addRibbonIcon("list-plus", "Add task", () => this.openQuickAdd());

		// obsidian://reps-add?text=... adds straight away; without text it opens the box.
		this.registerObsidianProtocolHandler("reps-add", async (params) => {
			const text = params.text?.trim();
			if (text) {
				await this.addTask(text);
			} else {
				this.openQuickAdd();
			}
		});

		this.addSettingTab(new RepsSettingTab(this.app, this));
	}

	async openPlanner(): Promise<void> {
		const { workspace } = this.app;
		const leaf = workspace.getLeavesOfType(PLANNER_VIEW)[0] ?? workspace.getLeaf("tab");
		if (leaf.view.getViewType() !== PLANNER_VIEW) {
			await leaf.setViewState({ type: PLANNER_VIEW, active: true });
		}
		await workspace.revealLeaf(leaf);
	}

	refreshPlanners(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(PLANNER_VIEW)) {
			if (leaf.view instanceof PlannerView) leaf.view.refresh();
		}
	}

	/** Opens the quick add box. Tasks whose text has no date get `defaults`. */
	openQuickAdd(initialText = "", defaults: TaskDefaults = {}): void {
		const inbox = inboxFilePath(this.settings.inboxPath);
		const name = inbox.slice(inbox.lastIndexOf("/") + 1).replace(/\.md$/i, "");
		new QuickAddModal(this.app, initialText, defaults, name, (text, chosen) => this.addTask(text, chosen)).open();
	}

	async addTask(text: string, defaults: TaskDefaults = {}): Promise<void> {
		const now = new Date();
		const task = applyDefaults(parseTask(text, now), defaults);
		if (!task.description) {
			new Notice("Nothing to add: the task is empty.");
			return;
		}

		const line = formatTask(task, {
			taskTag: this.settings.taskTag,
			created: this.settings.addCreatedDate ? toISODate(now) : undefined,
		});

		try {
			const file = await appendToInbox(this.app, this.settings.inboxPath, line);
			new Notice(`Added to ${file.basename}`);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			new Notice(`Couldn't add the task: ${message}`);
		}
	}

	async openInbox(): Promise<void> {
		const path = inboxFilePath(this.settings.inboxPath);
		await this.app.workspace.openLinkText(path, "", false);
	}

	async loadSettings(): Promise<void> {
		this.settings = { ...DEFAULT_SETTINGS, ...(await this.loadData()) };
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
