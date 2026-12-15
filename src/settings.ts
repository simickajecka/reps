import { App, PluginSettingTab, Setting } from "obsidian";
import type { ViewMode, WeekStart } from "./dates";
import type RepsPlugin from "./main";

export interface RepsSettings {
	inboxPath: string;
	taskTag: string;
	addCreatedDate: boolean;
	defaultView: ViewMode;
	weekStart: WeekStart;
	/** Minutes, for tasks with a start time and no end time. */
	defaultDuration: number;
}

export const DEFAULT_SETTINGS: RepsSettings = {
	inboxPath: "Inbox.md",
	taskTag: "",
	addCreatedDate: false,
	defaultView: "week",
	weekStart: 1,
	defaultDuration: 60,
};

export class RepsSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: RepsPlugin,
	) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Inbox note")
			.setDesc("New tasks are added to the end of this note. It's created if it doesn't exist.")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.inboxPath)
					.setValue(this.plugin.settings.inboxPath)
					.onChange(async (value) => {
						this.plugin.settings.inboxPath = value.trim() || DEFAULT_SETTINGS.inboxPath;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Task tag")
			.setDesc(
				"If the Tasks plugin uses a global filter such as #task, enter it here so every new task gets it.",
			)
			.addText((text) =>
				text
					.setPlaceholder("#task")
					.setValue(this.plugin.settings.taskTag)
					.onChange(async (value) => {
						this.plugin.settings.taskTag = value.trim();
						await this.plugin.saveSettings();
						await this.plugin.store.rebuild();
					}),
			);

		new Setting(containerEl)
			.setName("Add created date")
			.setDesc("Mark each new task with the day it was added (➕).")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.addCreatedDate).onChange(async (value) => {
					this.plugin.settings.addCreatedDate = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl).setName("Planner").setHeading();

		new Setting(containerEl)
			.setName("Default view")
			.setDesc("What the planner shows when you open it.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ day: "Day", "3day": "3 days", week: "Week", month: "Month" })
					.setValue(this.plugin.settings.defaultView)
					.onChange(async (value) => {
						this.plugin.settings.defaultView = value as ViewMode;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Default task length")
			.setDesc("How long a task with only a start time lasts in the time grid, and how long new tasks from a clicked slot are.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ "15": "15 minutes", "30": "30 minutes", "45": "45 minutes", "60": "1 hour", "90": "1½ hours", "120": "2 hours" })
					.setValue(String(this.plugin.settings.defaultDuration))
					.onChange(async (value) => {
						this.plugin.settings.defaultDuration = Number(value);
						await this.plugin.saveSettings();
						this.plugin.refreshPlanners();
					}),
			);

		new Setting(containerEl)
			.setName("Week starts on")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ "1": "Monday", "0": "Sunday" })
					.setValue(String(this.plugin.settings.weekStart))
					.onChange(async (value) => {
						this.plugin.settings.weekStart = value === "0" ? 0 : 1;
						await this.plugin.saveSettings();
						this.plugin.refreshPlanners();
					}),
			);
	}
}
