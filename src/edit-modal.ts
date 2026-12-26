import { App, Menu, Modal, Platform, setIcon } from "obsidian";
import { todayISO } from "./dates";
import { dueLabel, urgency } from "./deadlines";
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
	private dueEl!: HTMLInputElement;
	private flagEl!: HTMLButtonElement;
	private errorEl!: HTMLElement;
	private priority: Priority | null;
	private saving = false;
	/** Minutes from start to end, kept when the start moves. */
	private length = 0;

	constructor(
		app: App,
		private readonly task: TaskLine,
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
		const field = (row: HTMLElement, type: string, label: string, value = "") =>
			row.createEl("input", { type, value, cls: "reps-edit-field", attr: { "aria-label": label } });
		when.createSpan({ cls: "reps-edit-label reps-edit-name", text: "Day" });
		this.dateEl = field(when, "date", "Day", this.task.scheduled);
		this.startEl = field(when, "time", "Start time", this.task.startTime);
		when.createSpan({ cls: "reps-edit-label", text: "–" });
		this.endEl = field(when, "time", "End time", this.task.endTime);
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
		this.addDeadline(field);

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

	private addDeadline(field: (row: HTMLElement, type: string, label: string, value?: string) => HTMLInputElement): void {
		const row = this.contentEl.createDiv({ cls: "reps-edit-when reps-edit-due" });
		row.createSpan({ cls: "reps-edit-label reps-edit-name", text: "Deadline" });
		this.dueEl = field(row, "date", "Deadline", this.task.due);
		const left = row.createSpan();
		const remove = row.createEl("button", { cls: "clickable-icon reps-qa-icon", attr: { "aria-label": "Remove deadline" } });
		setIcon(remove, "x");
		const show = () => {
			const due = this.dueEl.value;
			const today = todayISO();
			const level = due && urgency({ ...this.task, due }, today);
			left.className = level ? `reps-due is-${level}` : "reps-edit-label";
			left.setText(due ? dueLabel(due, today) : "");
			remove.toggle(Boolean(due));
		};
		this.dueEl.addEventListener("input", show);
		remove.addEventListener("click", () => {
			this.dueEl.value = "";
			show();
		});
		show();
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
		if (this.saving) return;
		const text = this.inputEl.value.replace(/\s+/g, " ").trim();
		const scheduled = this.dateEl.value || null;
		const due = this.dueEl.value || null;
		// A task without a day isn't on the calendar, so it has no time either.
		const startTime = ((scheduled ?? due) && this.startEl.value) || null;
		const endTime = ((scheduled ?? due) && this.endEl.value) || null;

		if (!text) return this.fail("Type a task first.", this.inputEl);
		if (endTime && !startTime) return this.fail("Set a start time too.", this.startEl);
		// Hours written in the note as 23:00 - 01:00 may stay like that.
		const sameHours = startTime === (this.task.startTime ?? null) && endTime === (this.task.endTime ?? null);
		if (startTime && endTime && endTime <= startTime && !sameHours) return this.fail("The end must be after the start.", this.endEl);

		this.saving = true;
		try {
			await this.actions.save({ text, scheduled, due, startTime, endTime, priority: this.priority });
		} catch (error) {
			return this.fail(error instanceof Error ? error.message : String(error), this.inputEl);
		} finally {
			this.saving = false;
		}
		this.close();
	}

	private fail(message: string, field: HTMLInputElement): void {
		this.errorEl.setText(message);
		field.focus();
	}
}
