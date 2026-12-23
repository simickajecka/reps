import { App, Menu, Modal, Platform, setIcon } from "obsidian";
import { PRIORITY_CHOICES, closeOnOutsideClick, createTaskInput } from "./modal";
import type { Priority } from "./parser";
import type { TaskEdit, TaskLine } from "./tasks/line";
import { fromMinutes, toMinutes } from "./view/layout";

export interface EditActions {
	save(edit: TaskEdit): Promise<void>;
	remove(): Promise<void>;
	openNote(): void;
}

/**
 * Edits a task that's already in a note. The text is taken as written, with no
 * date reading, so a "Friday" in it stays; the day and time have their own fields.
 */
export class EditTaskModal extends Modal {
	private inputEl!: HTMLInputElement;
	private dateEl!: HTMLInputElement;
	private startEl!: HTMLInputElement;
	private endEl!: HTMLInputElement;
	private flagEl!: HTMLButtonElement;
	private errorEl!: HTMLElement;
	private priority: Priority | null;
	/** Minutes from start to end, kept when the start moves. */
	private length = 0;

	constructor(
		app: App,
		private readonly task: TaskLine,
		private readonly dateField: "scheduled" | "due",
		private readonly actions: EditActions,
	) {
		super(app);
		this.priority = task.priority ?? null;
	}

	onOpen(): void {
		this.modalEl.addClass("reps-modal");
		this.containerEl.addClass("reps-modal-container");
		closeOnOutsideClick(this);

		this.inputEl = createTaskInput(this, this.task.text, () => void this.submit());
		this.inputEl.addEventListener("input", () => this.errorEl.setText(""));
		this.errorEl = this.contentEl.createDiv({ cls: "reps-error" });

		const when = this.contentEl.createDiv({ cls: "reps-edit-when" });
		const field = (type: string, label: string, value = "") =>
			when.createEl("input", { type, value, cls: "reps-edit-field", attr: { "aria-label": label } });
		if (this.dateField === "due") when.createSpan({ cls: "reps-edit-label", text: "Due" });
		this.dateEl = field("date", "Date", this.task[this.dateField]);
		this.startEl = field("time", "Start time", this.task.startTime);
		when.createSpan({ cls: "reps-edit-label", text: "–" });
		this.endEl = field("time", "End time", this.task.endTime);
		const allDay = when.createEl("button", { cls: "reps-link-btn", text: "All day" });
		allDay.addEventListener("click", () => {
			this.startEl.value = "";
			this.endEl.value = "";
			this.measure();
		});
		this.startEl.addEventListener("change", () => {
			if (!this.startEl.value || !this.length) return;
			this.endEl.value = fromMinutes(toMinutes(this.startEl.value) + this.length);
		});
		this.endEl.addEventListener("change", () => this.measure());
		this.measure();

		const bar = this.contentEl.createDiv({ cls: "reps-qa-bar" });
		this.flagEl = bar.createEl("button", { cls: "clickable-icon reps-qa-icon", attr: { "aria-label": "Priority" } });
		setIcon(this.flagEl, "flag");
		this.flagEl.addEventListener("click", (event) => this.showPriorityMenu(event));
		this.showPriority();

		const note = bar.createEl("button", { cls: "clickable-icon reps-qa-icon", attr: { "aria-label": "Open note" } });
		setIcon(note, "file-text");
		note.addEventListener("click", () => {
			this.close();
			this.actions.openNote();
		});

		const remove = bar.createEl("button", { cls: "clickable-icon reps-qa-icon", attr: { "aria-label": "Delete task" } });
		setIcon(remove, "trash-2");
		remove.addEventListener("click", () => {
			if (!remove.hasClass("is-asking")) {
				remove.empty();
				remove.setText("Delete?");
				remove.addClass("is-asking");
				return;
			}
			this.close();
			void this.actions.remove();
		});

		bar
			.createEl("button", { cls: "reps-edit-save", text: "Save" })
			.addEventListener("click", () => void this.submit());

		// On a phone the keyboard would cover the box before you choose what to change.
		if (!Platform.isMobile) this.inputEl.focus();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private measure(): void {
		const { value: start } = this.startEl;
		const { value: end } = this.endEl;
		this.length = start && end ? Math.max(0, toMinutes(end) - toMinutes(start)) : 0;
	}

	private showPriority(): void {
		for (const p of ["highest", "high", "medium", "low", "lowest"]) this.flagEl.removeClass(`reps-prio-${p}`);
		this.flagEl.toggleClass("is-set", Boolean(this.priority));
		if (this.priority) this.flagEl.addClass(`reps-prio-${this.priority}`);
	}

	private showPriorityMenu(event: MouseEvent): void {
		const menu = new Menu();
		for (const [priority, title] of PRIORITY_CHOICES) {
			menu.addItem((item) =>
				item
					.setTitle(title)
					.setIcon("flag")
					.setChecked(this.priority === priority)
					.onClick(() => {
						this.priority = priority;
						this.showPriority();
					}),
			);
		}
		menu.showAtMouseEvent(event);
	}

	private async submit(): Promise<void> {
		const text = this.inputEl.value.replace(/\s+/g, " ").trim();
		const date = this.dateEl.value || null;
		// A task without a day isn't on the calendar, so it has no time either.
		const startTime = (date && this.startEl.value) || null;
		const endTime = (date && this.endEl.value) || null;

		if (!text) return this.fail("Type a task first.", this.inputEl);
		if (endTime && !startTime) return this.fail("Set a start time too.", this.startEl);
		if (startTime && endTime && endTime <= startTime) return this.fail("The end must be after the start.", this.endEl);

		await this.actions.save({ text, dateField: this.dateField, date, startTime, endTime, priority: this.priority });
		this.close();
	}

	private fail(message: string, field: HTMLInputElement): void {
		this.errorEl.setText(message);
		field.focus();
	}
}
