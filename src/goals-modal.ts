import { App, Modal, Platform, setIcon } from "obsidian";
import { type Goal, MAX_GOALS, cleanTag, goalsOf, isDone, readGoal, yearNote } from "./goals";
import { appendLine } from "./inbox";
import { closeOnOutsideClick } from "./modal";
import { type FormatOptions, formatTask, withTaskTag } from "./parser";
import { applyEdit } from "./tasks/line";
import type { TaskRef, TaskStore } from "./tasks/store";
import { handwriting } from "./view/marker";

interface Row {
	/** The goal in the note; none for a new one. */
	ref?: TaskRef;
	before: Goal;
	textEl: HTMLInputElement;
	tagEl: HTMLInputElement;
	dateEl: HTMLInputElement;
}

/** Where the goals of one year are written: what, by when, and the tag its work has. */
export class YearGoalsModal extends Modal {
	private rows: Row[] = [];
	private errorEl!: HTMLElement;
	private saving = false;

	constructor(
		app: App,
		private readonly store: TaskStore,
		private readonly year: string,
		private readonly format: FormatOptions,
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("reps-modal", "reps-goals-modal");
		this.containerEl.addClass("reps-modal-container");
		closeOnOutsideClick(this);

		const head = this.contentEl.createDiv("reps-goals-head");
		const title = head.createDiv({ cls: "reps-goals-year", attr: { role: "heading", "aria-label": `Goals for ${this.year}` } });
		title.appendChild(handwriting(this.year));
		const cancel = head.createEl("button", { cls: "clickable-icon reps-qa-icon", attr: { "aria-label": "Cancel" } });
		setIcon(cancel, "x");
		cancel.addEventListener("click", () => this.close());

		const goals = goalsOf(this.store.all(), this.year);
		for (const goal of goals.filter((each) => isDone(each.task))) {
			const done = this.contentEl.createDiv("reps-goals-done");
			setIcon(done.createSpan("reps-goals-done-mark"), "check");
			done.createSpan({ text: readGoal(goal.task, this.format.taskTag).text });
		}

		const tags = this.contentEl.createEl("datalist", { attr: { id: "reps-goal-tags" } });
		for (const tag of this.knownTags()) tags.createEl("option", { value: tag });

		const open = goals.filter((each) => !isDone(each.task));
		const list = this.contentEl.createDiv("reps-goals-list");
		for (let i = 0; i < Math.max(MAX_GOALS, open.length); i++) this.rows.push(this.renderRow(list, i, open[i]));

		this.errorEl = this.contentEl.createDiv("reps-error");
		const bar = this.contentEl.createDiv("reps-qa-bar");
		bar.createSpan({
			cls: "reps-goals-hint",
			text: `Tasks and focus time with the same tag count as work on a goal.${open.length ? " Empty a goal to remove it." : ""}`,
		});
		bar
			.createEl("button", { cls: "reps-edit-save", text: "Save" })
			.addEventListener("click", () => void this.submit());

		// On a phone the keyboard would cover the box.
		if (!Platform.isMobile) (this.rows.find((row) => !row.ref) ?? this.rows[0]).textEl.focus();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private renderRow(list: HTMLElement, index: number, ref?: TaskRef): Row {
		const before = ref ? readGoal(ref.task, this.format.taskTag) : { text: "", tag: "", deadline: "" };
		const el = list.createDiv("reps-goals-row");
		const field = (parent: HTMLElement, type: string, cls: string, value: string, label: string, attr: Record<string, string>) => {
			const input = parent.createEl("input", { type, cls, value, attr: { "aria-label": `Goal ${index + 1}: ${label}`, ...attr } });
			input.addEventListener("input", () => this.errorEl.setText(""));
			input.addEventListener("keydown", (event) => {
				if (event.key !== "Enter" || event.isComposing) return;
				event.preventDefault();
				void this.submit();
			});
			return input;
		};
		const textEl = field(el, "text", "reps-goals-text", before.text, "what you want to finish", {
			placeholder: ["What do you want to finish?", "And a second one?", "And a third?"][index] ?? "",
		});
		const more = el.createDiv("reps-goals-more");
		const tagEl = field(more, "text", "reps-edit-field reps-goals-tag", before.tag, "tag", {
			placeholder: "#tag",
			list: "reps-goal-tags",
			autocapitalize: "off",
		});
		more.createSpan({ cls: "reps-edit-label", text: "by" });
		const dateEl = field(more, "date", "reps-edit-field", before.deadline, "deadline", {
			min: `${this.year}-01-01`,
			max: `${this.year}-12-31`,
		});
		return { ref, before, textEl, tagEl, dateEl };
	}

	/** Tags in use, the most used first. */
	private knownTags(): string[] {
		const counts = new Map<string, number>();
		for (const { task } of this.store.all()) {
			for (const tag of task.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
		counts.delete(this.format.taskTag ?? "");
		return Array.from(counts.keys()).sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
	}

	private async submit(): Promise<void> {
		if (this.saving) return;
		const changes: { ref?: TaskRef; goal: Goal }[] = [];
		for (const row of this.rows) {
			const goal: Goal = {
				text: row.textEl.value.replace(/\s+/g, " ").trim(),
				tag: cleanTag(row.tagEl.value),
				deadline: row.dateEl.value,
			};
			const { before } = row;
			if (goal.text === before.text && goal.tag === before.tag && goal.deadline === before.deadline) continue;
			if (goal.text) {
				if (!goal.tag) return this.fail("Give the goal a tag, so Reps knows which tasks belong to it.", row.tagEl);
				if (!goal.deadline) return this.fail("Pick a deadline.", row.dateEl);
				if (goal.deadline.slice(0, 4) !== this.year) return this.fail(`Pick a deadline in ${this.year}.`, row.dateEl);
			} else if (!row.ref) {
				return this.fail("Write what you want to finish.", row.textEl);
			}
			changes.push({ ref: row.ref, goal });
		}

		this.saving = true;
		try {
			await this.save(changes);
			this.close();
		} catch (error) {
			this.errorEl.setText(error instanceof Error ? error.message : String(error));
		} finally {
			this.saving = false;
		}
	}

	private async save(changes: { ref?: TaskRef; goal: Goal }[]): Promise<void> {
		const added: string[] = [];
		for (const { ref, goal } of changes) {
			const text = `${goal.text} ${goal.tag}`;
			if (!ref) {
				added.push(formatTask({ description: text, tags: [goal.tag], due: goal.deadline }, this.format));
			} else if (!goal.text) {
				await this.store.removeLine(ref);
			} else {
				const { due, scheduled = null, startTime = null, endTime = null, priority = null } = ref.task;
				// A goal written by hand can have ⏳ for its deadline.
				const byDue = due !== undefined || !scheduled;
				await this.store.updateLine(ref, (line) =>
					applyEdit(line, {
						text: withTaskTag(text, this.format.taskTag),
						scheduled: byDue ? scheduled : goal.deadline,
						due: byDue ? goal.deadline : null,
						startTime,
						endTime,
						priority,
					}),
				);
			}
		}
		if (added.length) await appendLine(this.app, yearNote(this.year), added.join("\n"));
	}

	private fail(message: string, field: HTMLInputElement): void {
		this.errorEl.setText(message);
		field.focus();
	}
}
