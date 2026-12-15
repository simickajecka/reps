import { ItemView, Menu, Notice, Platform, TFile, WorkspaceLeaf, setIcon, type ViewStateResult } from "obsidian";
import { addDays, daysInView, fromISODate, sameMonth, stepAnchor, todayISO, type ViewMode } from "../dates";
import type RepsPlugin from "../main";
import type { Priority } from "../parser";
import { setDateField, setPriority, toggleDone } from "../tasks/line";
import type { TaskRef } from "../tasks/store";

export const PLANNER_VIEW = "reps-planner";

const MODES: { mode: ViewMode; label: string }[] = [
	{ mode: "day", label: "Day" },
	{ mode: "3day", label: "3 days" },
	{ mode: "week", label: "Week" },
	{ mode: "month", label: "Month" },
];

// Tasks plugin order: no priority sits between medium and low.
const PRIORITY_RANK: Record<Priority | "none", number> = {
	highest: 0,
	high: 1,
	medium: 2,
	none: 3,
	low: 4,
	lowest: 5,
};

const MONTH_CELL_LIMIT = 3;

interface PlannerState {
	mode?: ViewMode;
	tag?: string;
	showDone?: boolean;
}

export class PlannerView extends ItemView {
	private mode: ViewMode;
	private anchor = todayISO();
	private tag = "";
	private showDone = false;
	private draggedId: string | null = null;
	private renderTimer: number | undefined;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: RepsPlugin,
	) {
		super(leaf);
		this.mode = plugin.settings.defaultView;
	}

	getViewType(): string {
		return PLANNER_VIEW;
	}

	getDisplayText(): string {
		return "Planner";
	}

	getIcon(): string {
		return "calendar-days";
	}

	getState(): Record<string, unknown> {
		return { ...super.getState(), mode: this.mode, tag: this.tag, showDone: this.showDone };
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const saved = (state ?? {}) as PlannerState;
		if (saved.mode && MODES.some((m) => m.mode === saved.mode)) this.mode = saved.mode;
		if (typeof saved.tag === "string") this.tag = saved.tag;
		if (typeof saved.showDone === "boolean") this.showDone = saved.showDone;
		await super.setState(state, result);
		this.refresh();
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass("reps-planner");
		this.registerEvent(this.plugin.store.on("changed", () => this.scheduleRefresh()));
		this.refresh();
	}

	async onClose(): Promise<void> {
		window.clearTimeout(this.renderTimer);
	}

	refresh(): void {
		const root = this.contentEl;
		const body = root.querySelector(".reps-body");
		const scroll = body ? { top: body.scrollTop, left: body.scrollLeft } : null;

		root.empty();
		root.setAttr("data-mode", this.mode);

		const today = todayISO();
		const days = daysInView(this.mode, this.anchor, this.plugin.settings.weekStart);
		const tasks = this.filtered(this.plugin.store.all());

		this.renderHeader(root, days);
		if (this.mode !== "month" && days.includes(today)) this.renderOverdue(root, tasks, today);
		if (this.mode === "month") this.renderMonth(root, days, tasks, today);
		else this.renderColumns(root, days, tasks, today);

		const newBody = root.querySelector(".reps-body");
		if (newBody && scroll) {
			newBody.scrollTop = scroll.top;
			newBody.scrollLeft = scroll.left;
		}
	}

	private scheduleRefresh(): void {
		window.clearTimeout(this.renderTimer);
		this.renderTimer = window.setTimeout(() => this.refresh(), 80);
	}

	private setMode(mode: ViewMode): void {
		this.mode = mode;
		this.refresh();
		this.app.workspace.requestSaveLayout();
	}

	// ---------------------------------------------------------------- header

	private renderHeader(root: HTMLElement, days: string[]): void {
		const head = root.createDiv("reps-head");

		const titleRow = head.createDiv("reps-title-row");
		titleRow.createDiv({ cls: "reps-title", text: this.title(days) });

		const nav = titleRow.createDiv("reps-nav");
		iconButton(nav, "chevron-left", "Previous", () => {
			this.anchor = stepAnchor(this.mode, this.anchor, -1);
			this.refresh();
		});
		nav.createEl("button", { cls: "reps-pill-btn", text: "Today" }).addEventListener("click", () => {
			this.anchor = todayISO();
			this.refresh();
		});
		iconButton(nav, "chevron-right", "Next", () => {
			this.anchor = stepAnchor(this.mode, this.anchor, 1);
			this.refresh();
		});

		const controls = head.createDiv("reps-controls");
		const seg = controls.createDiv("reps-seg");
		for (const { mode, label } of MODES) {
			const button = seg.createEl("button", { text: label });
			if (mode === this.mode) button.addClass("is-active");
			button.addEventListener("click", () => this.setMode(mode));
		}

		const tools = controls.createDiv("reps-tools");
		this.renderTagFilter(tools);

		const doneToggle = iconButton(tools, "check-check", this.showDone ? "Hide completed" : "Show completed", () => {
			this.showDone = !this.showDone;
			this.refresh();
			this.app.workspace.requestSaveLayout();
		});
		doneToggle.toggleClass("is-active", this.showDone);

		const add = tools.createEl("button", { cls: "reps-add-btn", attr: { "aria-label": "Add task" } });
		setIcon(add, "plus");
		add.addEventListener("click", () => {
			const today = todayISO();
			this.plugin.openQuickAdd("", days.includes(today) || this.mode === "month" ? today : days[0]);
		});
	}

	private renderTagFilter(parent: HTMLElement): void {
		const counts = new Map<string, number>();
		for (const ref of this.plugin.store.all()) {
			for (const tag of ref.task.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
		if (!counts.size && !this.tag) return;

		const select = parent.createEl("select", { cls: "dropdown reps-tag-select" });
		select.createEl("option", { text: "All tags", value: "" });
		const tags = Array.from(counts.keys()).sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
		if (this.tag && !tags.includes(this.tag)) tags.unshift(this.tag);
		for (const tag of tags) select.createEl("option", { text: tag, value: tag });
		select.value = this.tag;
		select.addEventListener("change", () => {
			this.tag = select.value;
			this.refresh();
			this.app.workspace.requestSaveLayout();
		});
	}

	private title(days: string[]): string {
		const first = fromISODate(days[0]);
		switch (this.mode) {
			case "day":
				return first.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
			case "month":
				return fromISODate(this.anchor).toLocaleDateString(undefined, { month: "long", year: "numeric" });
			default: {
				const last = fromISODate(days[days.length - 1]);
				const start = first.toLocaleDateString(undefined, { day: "numeric", month: "short" });
				const end = last.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
				return `${start} – ${end}`;
			}
		}
	}

	// --------------------------------------------------------------- overdue

	private renderOverdue(root: HTMLElement, tasks: TaskRef[], today: string): void {
		const overdue = sortTasks(tasks.filter((ref) => !isDone(ref) && (placeDate(ref) ?? today) < today));
		if (!overdue.length) return;

		const box = root.createDiv("reps-overdue");
		const head = box.createDiv("reps-overdue-head");
		head.createSpan({ text: "Overdue" });
		head.createSpan({ cls: "reps-count", text: String(overdue.length) });
		const moveAll = head.createEl("button", { cls: "reps-link-btn", text: "Move all to today" });
		moveAll.addEventListener("click", async () => {
			for (const ref of overdue) await this.reschedule(ref, today);
		});

		const list = box.createDiv("reps-overdue-list");
		for (const ref of overdue) this.renderCard(list, ref);
	}

	// --------------------------------------------------- day / 3 days / week

	private renderColumns(root: HTMLElement, days: string[], tasks: TaskRef[], today: string): void {
		const byDay = groupByDay(tasks);
		const body = root.createDiv({ cls: `reps-body reps-cols reps-cols-${days.length}` });

		for (const day of days) {
			const col = body.createDiv("reps-col");
			col.toggleClass("is-today", day === today);
			col.toggleClass("is-past", day < today);
			this.makeDropTarget(col, day);

			const items = sortTasks(byDay.get(day) ?? []);
			const head = col.createDiv("reps-col-head");
			head.createSpan({ cls: "reps-col-weekday", text: relativeDay(day, today) ?? weekday(day) });
			head.createSpan({ cls: "reps-col-date", text: String(fromISODate(day).getDate()) });
			const open = items.filter((ref) => !isDone(ref)).length;
			if (open) head.createSpan({ cls: "reps-col-count", text: String(open) });
			iconButton(head, "plus", "Add task", () => this.plugin.openQuickAdd("", day)).addClass("reps-col-add");

			const list = col.createDiv("reps-col-list");
			if (!items.length) list.createDiv({ cls: "reps-empty", text: day < today ? "" : "No tasks" });
			for (const ref of items) this.renderCard(list, ref, day);
		}
	}

	private renderCard(parent: HTMLElement, ref: TaskRef, columnDay?: string): void {
		const { task } = ref;
		const done = isDone(ref);
		const today = todayISO();

		const card = parent.createDiv({ cls: `reps-card reps-prio-${task.priority ?? "none"}` });
		card.toggleClass("is-done", done);

		const check = card.createDiv({
			cls: "reps-check",
			attr: { role: "checkbox", "aria-checked": String(done), "aria-label": done ? "Reopen" : "Complete" },
		});
		if (done) setIcon(check, "check");
		check.addEventListener("click", (event) => {
			event.stopPropagation();
			card.toggleClass("is-done", !done);
			void this.toggle(ref);
		});

		const body = card.createDiv("reps-card-body");
		body.createDiv({ cls: "reps-card-text", text: displayText(task.text) });

		const meta = body.createDiv("reps-card-meta");
		if (!columnDay) {
			const date = placeDate(ref);
			if (date) meta.createSpan({ cls: "reps-date is-late", text: shortDate(date, today) });
		}
		if (task.due && task.scheduled && task.due !== columnDay) {
			meta.createSpan({
				cls: `reps-date${task.due < today && !done ? " is-late" : ""}`,
				text: `Due ${shortDate(task.due, today)}`,
			});
		}
		for (const tag of task.tags) meta.createSpan({ cls: "reps-tag", text: tag.slice(1) });
		if (task.recurrence) {
			const repeat = meta.createSpan({ cls: "reps-meta-icon", attr: { "aria-label": task.recurrence } });
			setIcon(repeat, "repeat");
		}
		meta.createSpan({ cls: "reps-src", text: basename(ref.path) });

		card.addEventListener("click", () => void this.openTask(ref));
		card.addEventListener("contextmenu", (event) => this.showCardMenu(event, ref));
		this.makeDraggable(card, ref);
	}

	// ----------------------------------------------------------------- month

	private renderMonth(root: HTMLElement, days: string[], tasks: TaskRef[], today: string): void {
		const byDay = groupByDay(tasks);
		const body = root.createDiv("reps-body reps-month");

		const names = body.createDiv("reps-month-names");
		for (const day of days.slice(0, 7)) names.createDiv({ text: weekday(day) });

		const grid = body.createDiv("reps-month-grid");
		for (const day of days) {
			const cell = grid.createDiv("reps-cell");
			cell.toggleClass("is-other", !sameMonth(day, this.anchor));
			cell.toggleClass("is-today", day === today);
			cell.createDiv({ cls: "reps-cell-date", text: String(fromISODate(day).getDate()) });
			this.makeDropTarget(cell, day);

			const items = sortTasks(byDay.get(day) ?? []);
			const list = cell.createDiv("reps-cell-list");
			for (const ref of items.slice(0, MONTH_CELL_LIMIT)) {
				const pill = list.createDiv({ cls: `reps-chip reps-prio-${ref.task.priority ?? "none"}` });
				pill.toggleClass("is-done", isDone(ref));
				pill.createSpan({ cls: "reps-chip-dot" });
				pill.createSpan({ cls: "reps-chip-text", text: displayText(ref.task.text) });
				this.makeDraggable(pill, ref);
			}
			if (items.length > MONTH_CELL_LIMIT) {
				list.createDiv({ cls: "reps-more", text: `+${items.length - MONTH_CELL_LIMIT} more` });
			}

			cell.addEventListener("click", () => {
				this.anchor = day;
				this.setMode("day");
			});
		}
	}

	// ------------------------------------------------------------- actions

	private showCardMenu(event: MouseEvent, ref: TaskRef): void {
		event.preventDefault();
		const today = todayISO();
		const menu = new Menu();
		menu.addItem((item) => item.setTitle("Today").setIcon("sun").onClick(() => this.reschedule(ref, today)));
		menu.addItem((item) =>
			item.setTitle("Tomorrow").setIcon("sunrise").onClick(() => this.reschedule(ref, addDays(today, 1))),
		);
		menu.addItem((item) =>
			item.setTitle("Next week").setIcon("calendar-plus").onClick(() => this.reschedule(ref, addDays(today, 7))),
		);
		if (ref.task.scheduled) {
			menu.addItem((item) =>
				item.setTitle("Remove date").setIcon("calendar-x").onClick(() => this.reschedule(ref, null)),
			);
		}
		menu.addSeparator();
		const priorities: [Priority | null, string][] = [
			["high", "High priority"],
			["medium", "Medium priority"],
			["low", "Low priority"],
			[null, "No priority"],
		];
		for (const [priority, title] of priorities) {
			menu.addItem((item) =>
				item
					.setTitle(title)
					.setIcon("flag")
					.setChecked((ref.task.priority ?? null) === priority)
					.onClick(() => this.write(ref, (line) => setPriority(line, priority))),
			);
		}
		menu.addSeparator();
		menu.addItem((item) => item.setTitle("Open note").setIcon("file-text").onClick(() => this.openTask(ref)));
		menu.showAtMouseEvent(event);
	}

	private makeDraggable(el: HTMLElement, ref: TaskRef): void {
		if (Platform.isMobile) return;
		el.draggable = true;
		el.addEventListener("dragstart", (event) => {
			event.stopPropagation();
			this.draggedId = ref.id;
			event.dataTransfer?.setData("text/plain", ref.id);
			if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
			el.addClass("is-dragging");
		});
		el.addEventListener("dragend", () => {
			this.draggedId = null;
			el.removeClass("is-dragging");
		});
	}

	private makeDropTarget(el: HTMLElement, day: string): void {
		if (Platform.isMobile) return;
		el.addEventListener("dragover", (event) => {
			if (!this.draggedId) return;
			event.preventDefault();
			el.addClass("is-drop-target");
		});
		el.addEventListener("dragleave", (event) => {
			if (!el.contains(event.relatedTarget as Node | null)) el.removeClass("is-drop-target");
		});
		el.addEventListener("drop", (event) => {
			event.preventDefault();
			el.removeClass("is-drop-target");
			const id = this.draggedId ?? event.dataTransfer?.getData("text/plain");
			const ref = this.plugin.store.all().find((r) => r.id === id);
			if (ref && placeDate(ref) !== day) void this.reschedule(ref, day);
		});
	}

	private async reschedule(ref: TaskRef, day: string | null): Promise<void> {
		// Move whichever date put the task on the calendar; undated tasks get scheduled.
		const field = ref.task.scheduled || !ref.task.due ? "scheduled" : "due";
		await this.write(ref, (line) => setDateField(line, field, day));
	}

	private async toggle(ref: TaskRef): Promise<void> {
		const api = this.plugin.store.tasksApi();
		if (api) {
			await this.write(ref, (line) => api.executeToggleTaskDoneCommand(line, ref.path));
			return;
		}
		if (ref.task.recurrence && !isDone(ref)) {
			new Notice("Install the Tasks plugin to create the next occurrence of repeating tasks.");
		}
		await this.write(ref, (line) => toggleDone(line, todayISO()));
	}

	private async write(ref: TaskRef, transform: (line: string) => string): Promise<void> {
		try {
			await this.plugin.store.updateLine(ref, transform);
		} catch (error) {
			new Notice(error instanceof Error ? error.message : String(error));
			this.refresh();
		}
	}

	private async openTask(ref: TaskRef): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(ref.path);
		if (!(file instanceof TFile)) return;
		const leaf = this.app.workspace.getLeavesOfType("markdown")[0] ?? this.app.workspace.getLeaf("tab");
		await leaf.openFile(file, { active: true, eState: { line: ref.line } });
	}

	// --------------------------------------------------------------- helpers

	private filtered(refs: TaskRef[]): TaskRef[] {
		const tag = this.tag.toLowerCase();
		return refs.filter((ref) => {
			if (ref.task.status === "-") return false;
			if (!this.showDone && isDone(ref)) return false;
			if (tag && !ref.task.tags.some((t) => t.toLowerCase() === tag)) return false;
			return placeDate(ref) !== undefined;
		});
	}
}

function iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLElement {
	const button = parent.createEl("button", { cls: "clickable-icon reps-icon-btn", attr: { "aria-label": label } });
	setIcon(button, icon);
	button.addEventListener("click", (event) => {
		event.stopPropagation();
		onClick();
	});
	return button;
}

function isDone(ref: TaskRef): boolean {
	return ref.task.status === "x" || ref.task.status === "X";
}

function placeDate(ref: TaskRef): string | undefined {
	return ref.task.scheduled ?? ref.task.due;
}

function groupByDay(refs: TaskRef[]): Map<string, TaskRef[]> {
	const byDay = new Map<string, TaskRef[]>();
	for (const ref of refs) {
		const day = placeDate(ref);
		if (!day) continue;
		const list = byDay.get(day);
		if (list) list.push(ref);
		else byDay.set(day, [ref]);
	}
	return byDay;
}

function sortTasks(refs: TaskRef[]): TaskRef[] {
	return [...refs].sort(
		(a, b) =>
			Number(isDone(a)) - Number(isDone(b)) ||
			PRIORITY_RANK[a.task.priority ?? "none"] - PRIORITY_RANK[b.task.priority ?? "none"] ||
			a.task.text.localeCompare(b.task.text),
	);
}

/** Task text for display: no tags (shown as chips), links shown by their label. */
function displayText(text: string): string {
	const cleaned = text
		.replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/(^|\s)#[^\s#]+/g, "$1")
		.replace(/\s+/g, " ")
		.trim();
	return cleaned || text;
}

function weekday(iso: string): string {
	return fromISODate(iso).toLocaleDateString(undefined, { weekday: "short" });
}

function relativeDay(iso: string, today: string): string | undefined {
	if (iso === today) return "Today";
	if (iso === addDays(today, 1)) return "Tomorrow";
	return undefined;
}

function shortDate(iso: string, today: string): string {
	if (iso === addDays(today, -1)) return "Yesterday";
	return relativeDay(iso, today) ?? fromISODate(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function basename(path: string): string {
	const name = path.slice(path.lastIndexOf("/") + 1);
	return name.endsWith(".md") ? name.slice(0, -3) : name;
}
