import { App, PluginSettingTab, Setting } from "obsidian";
import type { ViewMode, WeekStart } from "./dates";
import type RepsPlugin from "./main";

/** "obsidian" follows Obsidian; the others are for Reps alone. */
export type ColorScheme = "obsidian" | "light" | "dark";

export interface RepsSettings {
	inboxPath: string;
	taskTag: string;
	addCreatedDate: boolean;
	colorScheme: ColorScheme;
	defaultView: ViewMode;
	weekStart: WeekStart;
	/** Minutes, for tasks with a start time and no end time. */
	defaultDuration: number;
	showHabitsInPlanner: boolean;

	focusLogPath: string;
	/** Minutes. */
	focusMinutes: number;
	shortBreakMinutes: number;
	longBreakMinutes: number;
	longBreakEvery: number;
	focusSound: boolean;
	/** Name of an iOS Shortcut to run when a pomo starts on iPhone or iPad; empty for none. */
	focusShortcut: string;

	habitsFolder: string;
}

export const DEFAULT_SETTINGS: RepsSettings = {
	inboxPath: "Inbox.md",
	taskTag: "",
	addCreatedDate: false,
	colorScheme: "obsidian",
	defaultView: "week",
	weekStart: 1,
	defaultDuration: 60,
	showHabitsInPlanner: true,

	focusLogPath: "Focus log.md",
	focusMinutes: 25,
	shortBreakMinutes: 5,
	longBreakMinutes: 15,
	longBreakEvery: 4,
	focusSound: true,
	focusShortcut: "",

	habitsFolder: "Habits",
};

function minuteOptions(values: number[]): Record<string, string> {
	return Object.fromEntries(values.map((v) => [String(v), `${v} minutes`]));
}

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

		new Setting(containerEl)
			.setName("Color scheme")
			.setDesc("Light or dark for Reps only. The rest of Obsidian stays as it is.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ obsidian: "Same as Obsidian", light: "Light", dark: "Dark" })
					.setValue(this.plugin.settings.colorScheme)
					.onChange(async (value) => {
						this.plugin.settings.colorScheme = value as ColorScheme;
						this.plugin.applyColorScheme();
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl).setName("Planner").setHeading();

		new Setting(containerEl)
			.setName("Default view")
			.setDesc("What the planner shows when you open it.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ day: "Day", "3day": "3 days", week: "Week", month: "Month", year: "Year" })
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

		new Setting(containerEl)
			.setName("Show habits in planner")
			.setDesc("Today's habits appear above the planner when today is in view.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.showHabitsInPlanner).onChange(async (value) => {
					this.plugin.settings.showHabitsInPlanner = value;
					await this.plugin.saveSettings();
					this.plugin.refreshPlanners();
				}),
			);

		new Setting(containerEl).setName("Habits").setHeading();

		new Setting(containerEl)
			.setName("Habits folder")
			.setDesc("Each note in this folder is one habit. New habits are created here.")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.habitsFolder)
					.setValue(this.plugin.settings.habitsFolder)
					.onChange(async (value) => {
						this.plugin.settings.habitsFolder = value.trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.habitsFolder;
						await this.plugin.saveSettings();
						await this.plugin.habits.rebuild();
					}),
			);

		new Setting(containerEl).setName("Focus").setHeading();

		new Setting(containerEl)
			.setName("Focus log note")
			.setDesc("Each finished focus session is added to this note as one line.")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.focusLogPath)
					.setValue(this.plugin.settings.focusLogPath)
					.onChange(async (value) => {
						this.plugin.settings.focusLogPath = value.trim() || DEFAULT_SETTINGS.focusLogPath;
						await this.plugin.saveSettings();
					}),
			);

		const lengths: [keyof RepsSettings & ("focusMinutes" | "shortBreakMinutes" | "longBreakMinutes"), string, number[]][] = [
			["focusMinutes", "Focus length", [15, 20, 25, 30, 40, 45, 50, 60, 90]],
			["shortBreakMinutes", "Short break", [3, 5, 10, 15]],
			["longBreakMinutes", "Long break", [10, 15, 20, 25, 30]],
		];
		for (const [key, name, values] of lengths) {
			new Setting(containerEl).setName(name).addDropdown((dropdown) =>
				dropdown
					.addOptions(minuteOptions(values))
					.setValue(String(this.plugin.settings[key]))
					.onChange(async (value) => {
						this.plugin.settings[key] = Number(value);
						await this.plugin.saveSettings();
					}),
			);
		}

		new Setting(containerEl)
			.setName("Long break after")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ "2": "2 focus sessions", "3": "3 focus sessions", "4": "4 focus sessions", "5": "5 focus sessions", "6": "6 focus sessions" })
					.setValue(String(this.plugin.settings.longBreakEvery))
					.onChange(async (value) => {
						this.plugin.settings.longBreakEvery = Number(value);
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Sound")
			.setDesc("Chime when a focus session or break ends. On a phone, only while Obsidian is open.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.focusSound).onChange(async (value) => {
					this.plugin.settings.focusSound = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName("iPhone and iPad: run a Shortcut")
			.setDesc(
				"iOS pauses Obsidian in the background, so it can't ring when a pomo ends. Enter the name of a Shortcut that starts a timer, and Reps runs it with the minutes left each time a pomo or break starts. Leave empty to turn off.",
			)
			.addText((text) =>
				text
					.setPlaceholder("Focus timer")
					.setValue(this.plugin.settings.focusShortcut)
					.onChange(async (value) => {
						this.plugin.settings.focusShortcut = value.trim();
						await this.plugin.saveSettings();
					}),
			);
	}
}
