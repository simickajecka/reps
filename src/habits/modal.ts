import { App, Modal, Notice, Setting } from "obsidian";
import type { WeekStart } from "../dates";
import { type NewHabit, type Section } from "./note";
import type { Repeat } from "./schedule";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export class NewHabitModal extends Modal {
	private name = "";
	private icon = "";
	private kind: Repeat["kind"] = "daily";
	private days = new Set([1, 3, 5]);
	private times = 3;
	private every = 2;
	private goal = "";
	private unit = "";
	private section: Section = "anytime";
	private repeatDetail!: HTMLElement;

	constructor(
		app: App,
		private readonly weekStart: WeekStart,
		private readonly onCreate: (name: string, habit: NewHabit) => Promise<void>,
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("reps-habit-modal");
		this.titleEl.setText("New habit");
		const { contentEl } = this;

		new Setting(contentEl).setName("Name").addText((text) => {
			text.setPlaceholder("Gym, Read 30 pages, Drink water").onChange((v) => (this.name = v));
			window.setTimeout(() => text.inputEl.focus(), 0);
			text.inputEl.addEventListener("keydown", (event) => {
				if (event.key === "Enter" && !event.isComposing) void this.submit();
			});
		});

		new Setting(contentEl)
			.setName("Icon")
			.setDesc("An emoji, optional.")
			.addText((text) => {
				text.setPlaceholder("🏋️").onChange((v) => (this.icon = v.trim()));
				text.inputEl.addClass("reps-habit-icon-input");
			});

		new Setting(contentEl).setName("Repeat").addDropdown((dropdown) =>
			dropdown
				.addOptions({ daily: "Every day", days: "On certain days", weekly: "Some days a week", interval: "Every few days" })
				.setValue(this.kind)
				.onChange((v) => {
					this.kind = v as Repeat["kind"];
					this.renderRepeatDetail();
				}),
		);
		this.repeatDetail = contentEl.createDiv("reps-habit-repeat");
		this.renderRepeatDetail();

		new Setting(contentEl)
			.setName("Goal")
			.setDesc("Optional. An amount to reach each day, like 8 glasses or 30 pages.")
			.addText((text) => {
				text.setPlaceholder("8").onChange((v) => (this.goal = v.trim()));
				text.inputEl.type = "number";
				text.inputEl.min = "1";
				text.inputEl.addClass("reps-habit-goal-input");
			})
			.addText((text) => text.setPlaceholder("glasses").onChange((v) => (this.unit = v.trim())));

		new Setting(contentEl).setName("Time of day").addDropdown((dropdown) =>
			dropdown
				.addOptions({ anytime: "Anytime", morning: "Morning", afternoon: "Afternoon", evening: "Evening" })
				.setValue(this.section)
				.onChange((v) => (this.section = v as Section)),
		);

		new Setting(contentEl).addButton((button) =>
			button
				.setButtonText("Create habit")
				.setCta()
				.onClick(() => void this.submit()),
		);
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private renderRepeatDetail(): void {
		const el = this.repeatDetail;
		el.empty();
		if (this.kind === "days") {
			const row = el.createDiv("reps-habit-days");
			for (let i = 0; i < 7; i++) {
				const day = (this.weekStart + i) % 7;
				const button = row.createEl("button", { text: DAY_LETTERS[day], attr: { "aria-label": DAY_LABELS[day] } });
				button.toggleClass("is-active", this.days.has(day));
				button.addEventListener("click", () => {
					if (this.days.has(day)) this.days.delete(day);
					else this.days.add(day);
					button.toggleClass("is-active", this.days.has(day));
				});
			}
		} else if (this.kind === "weekly") {
			new Setting(el).setName("Times a week").addDropdown((dropdown) =>
				dropdown
					.addOptions(Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [String(n), String(n)])))
					.setValue(String(this.times))
					.onChange((v) => (this.times = Number(v))),
			);
		} else if (this.kind === "interval") {
			new Setting(el).setName("Every").addDropdown((dropdown) =>
				dropdown
					.addOptions(Object.fromEntries([2, 3, 4, 5, 6, 7, 10, 14].map((n) => [String(n), `${n} days`])))
					.setValue(String(this.every))
					.onChange((v) => (this.every = Number(v))),
			);
		}
	}

	private repeat(): Repeat | undefined {
		switch (this.kind) {
			case "daily":
				return { kind: "daily" };
			case "days":
				if (!this.days.size) return undefined;
				return this.days.size === 7 ? { kind: "daily" } : { kind: "days", days: Array.from(this.days).sort((a, b) => a - b) };
			case "weekly":
				return { kind: "weekly", times: this.times };
			case "interval":
				return { kind: "interval", every: this.every };
		}
	}

	private async submit(): Promise<void> {
		const repeat = this.repeat();
		if (!this.name.trim()) {
			new Notice("Give the habit a name.");
			return;
		}
		if (!repeat) {
			new Notice("Pick at least one day.");
			return;
		}
		const goal = Number(this.goal);
		try {
			await this.onCreate(this.name.trim(), {
				repeat,
				goal: goal > 1 ? goal : undefined,
				unit: goal > 1 ? this.unit || undefined : undefined,
				section: this.section,
				icon: this.icon || undefined,
			});
			this.close();
		} catch (error) {
			new Notice(error instanceof Error ? error.message : String(error));
		}
	}
}

/** Asks for one line of text. */
export class PromptModal extends Modal {
	constructor(
		app: App,
		private readonly title: string,
		private readonly value: string,
		private readonly placeholder: string,
		private readonly onSubmit: (value: string) => void,
		private readonly numeric = false,
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText(this.title);
		this.modalEl.addClass("reps-prompt-modal");
		const input = this.contentEl.createEl("input", { type: this.numeric ? "number" : "text", cls: "reps-prompt-input" });
		input.value = this.value;
		input.placeholder = this.placeholder;
		const submit = () => {
			this.onSubmit(input.value.trim());
			this.close();
		};
		input.addEventListener("keydown", (event) => {
			if (event.key === "Enter" && !event.isComposing) submit();
		});
		new Setting(this.contentEl).addButton((button) => button.setButtonText("Save").setCta().onClick(submit));
		window.setTimeout(() => {
			input.focus();
			input.select();
		}, 0);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
