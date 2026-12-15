import { Notice, Plugin } from "obsidian";
import { appendToInbox, inboxFilePath } from "./inbox";
import { QuickAddModal } from "./modal";
import { formatTask, parseTask, toISODate } from "./parser";
import { DEFAULT_SETTINGS, RepsSettingTab, type RepsSettings } from "./settings";

export default class RepsPlugin extends Plugin {
	settings: RepsSettings = { ...DEFAULT_SETTINGS };

	async onload(): Promise<void> {
		await this.loadSettings();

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

	openQuickAdd(initialText = ""): void {
		new QuickAddModal(this.app, initialText, (text) => this.addTask(text)).open();
	}

	async addTask(text: string): Promise<void> {
		const now = new Date();
		const task = parseTask(text, now);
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
