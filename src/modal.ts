import { App, Menu, Modal, setIcon } from "obsidian";
import { addDays, daysLabel, todayISO } from "./dates";
import { type Priority, type TaskDefaults, parseTask, setPriorityToken, tasksToAdd } from "./parser";

export const PRIORITY_CHOICES: [Priority | null, string][] = [
	["high", "High"],
	["medium", "Medium"],
	["low", "Low"],
	[null, "None"],
];

/**
 * Closes a box when both the press and the release are outside it. Selecting
 * text and letting go past the edge doesn't count.
 */
export function closeOnOutsideClick(modal: Modal): void {
	const { containerEl, modalEl } = modal;
	const isOutside = (event: Event) => !modalEl.contains(event.target as Node);
	let pressedOutside = false;
	containerEl.addEventListener("pointerdown", (event) => (pressedOutside = isOutside(event)));
	containerEl.addEventListener("click", (event) => {
		if (pressedOutside && isOutside(event)) modal.close();
	});
}

/** The first row of a task box: the text, and a button to cancel. */
export function createTaskInput(modal: Modal, value: string, onEnter: () => void): HTMLInputElement {
	const row = modal.contentEl.createDiv({ cls: "reps-qa-row" });
	const input = row.createEl("input", {
		type: "text",
		cls: "reps-qa-input",
		attr: {
			placeholder: "What would you like to do?",
			"aria-label": "Task",
			enterkeyhint: "send",
			autocapitalize: "off",
		},
	});
	input.value = value;
	input.addEventListener("keydown", (event) => {
		if (event.key === "Enter" && !event.isComposing) {
			event.preventDefault();
			onEnter();
		}
	});
	const cancel = row.createEl("button", { cls: "clickable-icon reps-qa-icon", attr: { "aria-label": "Cancel" } });
	setIcon(cancel, "x");
	cancel.addEventListener("click", () => modal.close());
	return input;
}

export class QuickAddModal extends Modal {
	private inputEl!: HTMLInputElement;
	private dateEl!: HTMLButtonElement;
	private flagEl!: HTMLButtonElement;
	private tagEl!: HTMLButtonElement;
	private errorEl!: HTMLElement;
	private added = false;

	constructor(
		app: App,
		private readonly initialText: string,
		private defaults: TaskDefaults,
		private readonly inboxName: string,
		private readonly onSubmit: (text: string, defaults: TaskDefaults) => Promise<void>,
		private readonly onClosed?: (added: boolean) => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("reps-modal");
		this.containerEl.addClass("reps-modal-container");
		closeOnOutsideClick(this);

		this.inputEl = createTaskInput(this, this.initialText, () => void this.submit());
		this.errorEl = this.contentEl.createDiv({ cls: "reps-error" });

		const bar = this.contentEl.createDiv({ cls: "reps-qa-bar" });

		this.dateEl = bar.createEl("button", { cls: "reps-qa-date" });
		this.dateEl.addEventListener("click", (event) => this.showDateMenu(event));

		this.flagEl = bar.createEl("button", { cls: "clickable-icon reps-qa-icon", attr: { "aria-label": "Priority" } });
		setIcon(this.flagEl, "flag");
		this.flagEl.addEventListener("click", (event) => this.showPriorityMenu(event));

		this.tagEl = bar.createEl("button", { cls: "clickable-icon reps-qa-icon", attr: { "aria-label": "Add tag" } });
		setIcon(this.tagEl, "tag");
		this.tagEl.addEventListener("click", () => {
			this.inputEl.value = `${this.inputEl.value.trimEnd()} #`.trimStart();
			this.focusEnd();
		});

		const list = bar.createDiv({ cls: "reps-qa-list" });
		setIcon(list.createSpan({ cls: "reps-qa-list-icon" }), "inbox");
		list.createSpan({ text: this.inboxName });

		const send = bar.createEl("button", { cls: "reps-qa-send", attr: { "aria-label": "Add task" } });
		setIcon(send, "send");
		send.addEventListener("click", () => void this.submit());

		this.inputEl.addEventListener("input", () => {
			this.errorEl.setText("");
			this.update();
		});

		this.update();
		this.focusEnd();
	}

	onClose(): void {
		this.contentEl.empty();
		this.onClosed?.(this.added);
	}

	private update(): void {
		const tasks = tasksToAdd(parseTask(this.inputEl.value), this.defaults);
		const task = tasks[0];

		this.dateEl.empty();
		setIcon(this.dateEl.createSpan({ cls: "reps-qa-date-icon" }), "calendar");
		const day = task.scheduled ?? task.due;
		let label = "Date";
		if (day) {
			const days = tasks.map((t) => t.scheduled ?? t.due ?? day);
			label = `${task.due && !task.scheduled ? "Due " : ""}${daysLabel(days)}`;
			if (task.startTime) label += `, ${task.startTime}${task.endTime ? `–${task.endTime}` : ""}`;
		}
		this.dateEl.createSpan({ text: label });
		this.dateEl.toggleClass("has-date", Boolean(day));

		for (const p of ["highest", "high", "medium", "low", "lowest"]) this.flagEl.removeClass(`reps-prio-${p}`);
		this.flagEl.toggleClass("is-set", Boolean(task.priority));
		if (task.priority) this.flagEl.addClass(`reps-prio-${task.priority}`);
		this.tagEl.toggleClass("is-set", task.tags.length > 0);
	}

	private showDateMenu(event: MouseEvent): void {
		const today = todayISO();
		const menu = new Menu();
		const pick = (date: string | undefined) => {
			// Another day keeps the hours picked in the planner.
			this.defaults = date ? { ...this.defaults, date, dates: undefined } : {};
			this.update();
			this.focusEnd();
		};
		menu.addItem((item) => item.setTitle("Today").setIcon("sun").onClick(() => pick(today)));
		menu.addItem((item) => item.setTitle("Tomorrow").setIcon("sunrise").onClick(() => pick(addDays(today, 1))));
		menu.addItem((item) => item.setTitle("Next week").setIcon("calendar-plus").onClick(() => pick(addDays(today, 7))));
		menu.addItem((item) => item.setTitle("No date").setIcon("calendar-x").onClick(() => pick(undefined)));
		menu.showAtMouseEvent(event);
	}

	private showPriorityMenu(event: MouseEvent): void {
		const menu = new Menu();
		for (const [priority, title] of PRIORITY_CHOICES) {
			menu.addItem((item) =>
				item
					.setTitle(title)
					.setIcon("flag")
					.onClick(() => {
						this.inputEl.value = setPriorityToken(this.inputEl.value, priority);
						this.update();
						this.focusEnd();
					}),
			);
		}
		menu.showAtMouseEvent(event);
	}

	private focusEnd(): void {
		this.inputEl.focus();
		const end = this.inputEl.value.length;
		this.inputEl.setSelectionRange(end, end);
	}

	private async submit(): Promise<void> {
		const text = this.inputEl.value.trim();
		if (!parseTask(text).description) {
			this.errorEl.setText("Type a task first.");
			this.inputEl.focus();
			return;
		}
		await this.onSubmit(text, this.defaults);
		this.added = true;
		this.close();
	}
}
