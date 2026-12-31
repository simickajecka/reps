import { App, FuzzySuggestModal } from "obsidian";
import type { TaskRef } from "../tasks/store";
import { displayText } from "../text";

/** Open tasks to focus on, soonest first; undated tasks last. */
export function focusCandidates(refs: TaskRef[]): TaskRef[] {
	return refs
		.filter((ref) => ref.task.status === " " || ref.task.status === "/")
		.sort((a, b) => {
			const da = a.task.scheduled ?? a.task.due ?? "9999";
			const db = b.task.scheduled ?? b.task.due ?? "9999";
			return da.localeCompare(db) || (a.task.startTime ?? "99").localeCompare(b.task.startTime ?? "99");
		});
}

export class TaskPickModal extends FuzzySuggestModal<TaskRef> {
	constructor(
		app: App,
		private readonly refs: TaskRef[],
		private readonly onPick: (ref: TaskRef) => void,
	) {
		super(app);
		this.modalEl.addClass("reps-pick-modal");
		this.setPlaceholder("Focus on which task?");
	}

	getItems(): TaskRef[] {
		return this.refs;
	}

	getItemText(ref: TaskRef): string {
		const date = ref.task.scheduled ?? ref.task.due;
		return `${displayText(ref.task.text)}${date ? `  ·  ${date}` : ""}`;
	}

	onChooseItem(ref: TaskRef): void {
		this.onPick(ref);
	}
}
