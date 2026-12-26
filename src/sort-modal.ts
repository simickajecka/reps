import { App, Modal, setIcon } from "obsidian";
import { addDays, todayISO } from "./dates";
import { appendLine } from "./inbox";
import { closeOnOutsideClick } from "./modal";
import { dayLoads, laterNote, loadLabel, unsorted } from "./sort";
import { setDateField } from "./tasks/line";
import type { TaskRef, TaskStore } from "./tasks/store";
import { displayText } from "./text";

/** A second tap this soon was meant for the task before. */
const SETTLE_MS = 250;

type Outcome = { day: string } | "later" | "deleted";

interface Step {
	outcome: Outcome;
	undo: () => Promise<void>;
}

/**
 * Goes through the tasks without a day, one at a time: today, tomorrow, another
 * day or later. There's no way to skip one, because the point is to decide.
 */
export class SortInboxModal extends Modal {
	private readonly today = todayISO();
	private readonly laterPath: string;
	private loads = new Map<string, number>();
	private queue: TaskRef[] = [];
	private waiting: TaskRef[] = [];
	private readonly steps: Step[] = [];
	private inLater = false;
	private picking = false;
	private busy = false;
	private shownAt = 0;
	private error = "";

	constructor(
		app: App,
		private readonly store: TaskStore,
		private readonly inboxPath: string,
		private readonly taskTag: string,
	) {
		super(app);
		this.laterPath = laterNote(inboxPath);
	}

	onOpen(): void {
		this.modalEl.addClass("reps-modal", "reps-sort-modal");
		this.containerEl.addClass("reps-modal-container");
		closeOnOutsideClick(this);

		const all = this.store.all();
		this.loads = dayLoads(all);
		this.queue = unsorted(all, this.inboxPath);
		// What was put off before. Tasks sent there now don't come back in the same round.
		this.waiting = unsorted(all, this.laterPath);

		this.contentEl.setAttr("tabindex", "-1");
		this.contentEl.addEventListener("keydown", (event) => this.onKey(event));
		this.render();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private get current(): TaskRef | undefined {
		return this.queue[this.steps.length];
	}

	private render(): void {
		const root = this.contentEl;
		root.empty();

		const task = this.current;
		const head = root.createDiv("reps-sort-head");
		head.createDiv({ cls: "reps-sort-title", text: this.inLater ? "Later" : "Inbox", attr: { role: "heading" } });
		if (task) head.createSpan({ cls: "reps-sort-progress", text: `${this.steps.length + 1} of ${this.queue.length}` });
		const close = head.createEl("button", { cls: "clickable-icon reps-qa-icon", attr: { "aria-label": "Close" } });
		setIcon(close, "x");
		close.addEventListener("click", () => this.close());

		if (task) this.renderTask(root, task);
		else this.renderEnd(root);
		// The buttons are new each time, and the keys work while the box has the focus.
		if (!this.picking) root.focus({ preventScroll: true });
	}

	private renderTask(root: HTMLElement, ref: TaskRef): void {
		const { task } = ref;
		const track = root.createDiv("reps-sort-track");
		track.createDiv().style.width = `${(this.steps.length / this.queue.length) * 100}%`;

		const card = root.createDiv(`reps-sort-card reps-prio-${task.priority ?? "none"}`);
		card.createDiv({ cls: "reps-sort-text", text: displayText(task.text) });
		const tags = task.tags.filter((tag) => tag.toLowerCase() !== this.taskTag.toLowerCase());
		const facts = [task.startTime, ...tags].filter((fact): fact is string => Boolean(fact));
		if (facts.length) card.createDiv({ cls: "reps-sort-facts", text: facts.join("  ") });

		root.createDiv({ cls: "reps-error", text: this.error });

		const choices = root.createDiv("reps-sort-choices");
		const choice = (icon: string, label: string, detail: string, onClick: () => void) => {
			const button = choices.createEl("button", { cls: "reps-sort-choice" });
			setIcon(button.createSpan("reps-sort-icon"), icon);
			button.createSpan({ cls: "reps-sort-label", text: label });
			button.createSpan({ cls: "reps-sort-detail", text: detail });
			button.addEventListener("click", onClick);
		};
		const tomorrow = addDays(this.today, 1);
		choice("sun", "Today", this.load(this.today), () => void this.schedule(ref, this.today));
		choice("sunrise", "Tomorrow", this.load(tomorrow), () => void this.schedule(ref, tomorrow));
		choice("archive", "Later", this.inLater ? "Leave it here" : "No day", () => void this.putOff(ref));

		const foot = root.createDiv("reps-sort-foot");
		if (this.picking) {
			this.renderPicker(foot, ref);
			return;
		}
		quietButton(foot, "calendar", "Another day", () => {
			this.picking = true;
			this.render();
		});
		quietButton(foot, "trash-2", "Delete", () => void this.remove(ref));
		this.renderUndo(foot);
	}

	private renderPicker(foot: HTMLElement, ref: TaskRef): void {
		const input = foot.createEl("input", {
			type: "date",
			cls: "reps-edit-field reps-sort-date",
			attr: { "aria-label": "Day", min: this.today },
		});
		const set = foot.createEl("button", { cls: "reps-edit-save", text: "Set day" });
		set.disabled = true;
		input.addEventListener("input", () => {
			set.disabled = !input.value || input.value < this.today;
		});
		input.addEventListener("keydown", (event) => {
			if (event.key === "Enter" && !set.disabled) void this.schedule(ref, input.value);
		});
		set.addEventListener("click", () => void this.schedule(ref, input.value));
		quietButton(foot, "x", "Back", () => {
			this.picking = false;
			this.render();
		});
		input.focus();
	}

	private renderEnd(root: HTMLElement): void {
		const end = root.createDiv("reps-sort-end");
		setIcon(end.createDiv("reps-sort-mark"), "check");
		const sorted = this.steps.length > 0;
		end.createDiv({ cls: "reps-sort-text", text: sorted ? `${this.inLater ? "Later" : "Inbox"} sorted` : "Nothing to sort" });
		end.createDiv({ cls: "reps-sort-facts", text: sorted ? this.summary() : "Tasks you add without a day show up here." });

		const buttons = root.createDiv("reps-sort-foot reps-sort-end-foot");
		this.renderUndo(buttons);
		if (!this.inLater && this.waiting.length) {
			quietButton(buttons, "archive", `Look through Later (${this.waiting.length})`, () => this.openLater());
		}
		buttons.createEl("button", { cls: "reps-edit-save", text: "Done" }).addEventListener("click", () => this.close());
	}

	private renderUndo(parent: HTMLElement): void {
		if (this.steps.length) quietButton(parent, "undo-2", "Undo", () => void this.undo()).addClass("reps-sort-undo");
	}

	/** "2 today · 1 tomorrow · 1 later" */
	private summary(): string {
		const counts = new Map<string, number>();
		for (const { outcome } of this.steps) {
			const name = typeof outcome === "string" ? outcome : this.dayName(outcome.day);
			counts.set(name, (counts.get(name) ?? 0) + 1);
		}
		return ["today", "tomorrow", "on another day", "later", "deleted"]
			.filter((name) => counts.has(name))
			.map((name) => `${counts.get(name)} ${name}`)
			.join(" · ");
	}

	private dayName(day: string): string {
		if (day === this.today) return "today";
		return day === addDays(this.today, 1) ? "tomorrow" : "on another day";
	}

	private load(day: string): string {
		return loadLabel(this.loads.get(day) ?? 0);
	}

	private changeLoad(day: string, by: number): void {
		this.loads.set(day, (this.loads.get(day) ?? 0) + by);
	}

	/** Goes through what was put off earlier. */
	private openLater(): void {
		this.inLater = true;
		this.queue = this.waiting;
		this.steps.length = 0;
		this.render();
	}

	private async schedule(ref: TaskRef, day: string): Promise<void> {
		await this.decide(async () => {
			const raw = setDateField(ref.raw, "scheduled", day);
			let undo: () => Promise<void>;
			if (this.inLater) {
				// It has a day now, so it doesn't belong in the Later note any more.
				const moved = await this.store.moveTask(ref, this.inboxPath, () => raw);
				undo = async () => void (await this.store.moveTask(moved, this.laterPath, () => ref.raw));
			} else {
				await this.store.updateLine(ref, () => raw);
				undo = () => this.store.updateLine({ ...ref, raw }, () => ref.raw);
			}
			this.changeLoad(day, 1);
			return { outcome: { day }, undo };
		});
	}

	private async putOff(ref: TaskRef): Promise<void> {
		await this.decide(async () => {
			if (this.inLater) return { outcome: "later", undo: async () => {} };
			const moved = await this.store.moveTask(ref, this.laterPath);
			return { outcome: "later", undo: async () => void (await this.store.moveTask(moved, ref.path)) };
		});
	}

	private async remove(ref: TaskRef): Promise<void> {
		await this.decide(async () => {
			await this.store.removeLine(ref);
			return { outcome: "deleted", undo: async () => void (await appendLine(this.app, ref.path, ref.raw)) };
		});
	}

	/** Writes one decision and shows the next task. */
	private async decide(write: () => Promise<Step>): Promise<void> {
		await this.whileBusy(async () => {
			this.steps.push(await write());
			this.picking = false;
		});
	}

	private async undo(): Promise<void> {
		await this.whileBusy(async () => {
			const step = this.steps[this.steps.length - 1];
			if (!step) return;
			await step.undo();
			this.steps.pop();
			if (typeof step.outcome !== "string") this.changeLoad(step.outcome.day, -1);
		});
	}

	private async whileBusy(work: () => Promise<void>): Promise<void> {
		if (this.busy || performance.now() - this.shownAt < SETTLE_MS) return;
		this.busy = true;
		this.error = "";
		try {
			await work();
		} catch (error) {
			this.error = error instanceof Error ? error.message : String(error);
			const before = this.current?.raw;
			this.reread();
			if (this.current?.raw !== before) this.error = "The last task changed in its note, so it was left as it is.";
		} finally {
			this.busy = false;
		}
		// Closed while it was being saved.
		if (this.contentEl.isConnected) this.render();
		this.shownAt = performance.now();
	}

	/** The note may have changed underneath, so what's left is taken from it again. */
	private reread(): void {
		const sorted = this.queue.slice(0, this.steps.length);
		const raws = new Set(sorted.map((ref) => ref.raw));
		const left = unsorted(this.store.all(), this.inLater ? this.laterPath : this.inboxPath);
		this.queue = [...sorted, ...left.filter((ref) => !raws.has(ref.raw))];
	}

	private onKey(event: KeyboardEvent): void {
		const ref = this.current;
		if (!ref || this.picking || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
		if (event.key === "1") void this.schedule(ref, this.today);
		else if (event.key === "2") void this.schedule(ref, addDays(this.today, 1));
		else if (event.key === "3") void this.putOff(ref);
		else return;
		event.preventDefault();
	}
}

function quietButton(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLElement {
	const button = parent.createEl("button", { cls: "reps-sort-quiet" });
	setIcon(button.createSpan("reps-sort-quiet-icon"), icon);
	button.createSpan({ text: label });
	button.addEventListener("click", onClick);
	return button;
}
