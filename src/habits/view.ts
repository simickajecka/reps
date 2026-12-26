import { ItemView, Menu, Notice, TFile, WorkspaceLeaf, setIcon, type ViewStateResult } from "obsidian";
import { addDays, fromISODate, monthGrid, sameMonth, startOfMonth, startOfWeek, todayISO } from "../dates";
import type RepsPlugin from "../main";
import { WhenShown } from "../view/when-shown";
import { NewHabitModal, PromptModal } from "./modal";
import { type Section } from "./note";
import { type Checkin, checkinValue, dayState, describeRepeat, isDue, monthStats, streaks, totalDone } from "./schedule";
import { type Habit, tapCheckin, toggleCheckin } from "./store";

export const HABITS_VIEW = "reps-habits";

const SECTION_LABEL: Record<Section, string> = {
	morning: "Morning",
	afternoon: "Afternoon",
	evening: "Evening",
	anytime: "Anytime",
};
const NOTE_LIMIT = 8;

export class HabitsView extends ItemView {
	private date = todayISO();
	private today = todayISO();
	private selected?: string;
	private month = startOfMonth(todayISO());
	private showArchived = false;
	private listScroll = 0;
	private renderTimer: number | undefined;
	private readonly shown = new WhenShown(this.contentEl, () => this.render());

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: RepsPlugin,
	) {
		super(leaf);
	}

	getViewType(): string {
		return HABITS_VIEW;
	}

	getDisplayText(): string {
		return "Habits";
	}

	getIcon(): string {
		return "target";
	}

	getState(): Record<string, unknown> {
		return { ...super.getState(), selected: this.selected };
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const saved = (state ?? {}) as { selected?: string };
		if (typeof saved.selected === "string") this.selected = saved.selected;
		await super.setState(state, result);
		this.render();
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass("reps-habits");
		this.register(() => this.shown.stop());
		this.addAction("calendar-days", "Open planner", () => void this.plugin.openPlanner());
		this.plugin.addFocusAction(this);
		this.registerEvent(
			this.plugin.habits.on("changed", () => {
				window.clearTimeout(this.renderTimer);
				this.renderTimer = window.setTimeout(() => this.render(), 50);
			}),
		);
		this.registerInterval(window.setInterval(() => this.rollDay(), 60_000));
		// Phones pause Obsidian in the background, so it can be another day when it's back.
		this.registerDomEvent(this.contentEl.doc, "visibilitychange", () => this.rollDay());
		this.render();
	}

	async onClose(): Promise<void> {
		window.clearTimeout(this.renderTimer);
	}

	/** Opens a habit's details. */
	select(path: string | undefined): void {
		this.selected = path;
		this.month = startOfMonth(todayISO());
		this.render();
		this.app.workspace.requestSaveLayout();
	}

	/** Follows midnight when the view shows today. */
	private rollDay(): void {
		const today = todayISO();
		if (today === this.today) return;
		if (this.date === this.today) this.date = today;
		this.today = today;
		this.render();
	}

	render(): void {
		if (!this.shown.ready()) return;
		const root = this.contentEl;
		const list = root.querySelector(".reps-hb-list");
		// On a phone the list is hidden while one habit is open.
		if (list?.clientHeight) this.listScroll = list.scrollTop;
		root.empty();

		const habits = this.plugin.habits.all();
		const selected = this.selected ? this.plugin.habits.get(this.selected) : undefined;
		root.toggleClass("has-detail", Boolean(selected));

		this.renderHeader(root);
		if (!habits.length) {
			this.renderEmpty(root);
			return;
		}

		const body = root.createDiv("reps-hb-body");
		const listEl = body.createDiv("reps-hb-list");
		this.renderWeek(listEl, habits);
		this.renderList(listEl, habits);
		if (selected) this.renderDetail(body.createDiv("reps-hb-detail"), selected);
		listEl.scrollTop = this.listScroll;
	}

	// ---------------------------------------------------------------- header

	private renderHeader(root: HTMLElement): void {
		const head = root.createDiv("reps-hb-head");
		head.createDiv({ cls: "reps-hb-title", text: "Habits" });
		const add = head.createEl("button", { cls: "reps-add-btn", attr: { "aria-label": "New habit" } });
		setIcon(add, "plus");
		add.addEventListener("click", () => this.newHabit());
	}

	newHabit(): void {
		new NewHabitModal(this.app, this.plugin.settings.weekStart, async (name, habit) => {
			const file = await this.plugin.habits.create(name, habit);
			await this.plugin.habits.index(file);
			this.select(file.path);
		}).open();
	}

	private renderEmpty(root: HTMLElement): void {
		const empty = root.createDiv("reps-hb-empty");
		setIcon(empty.createDiv("reps-hb-empty-icon"), "target");
		empty.createDiv({ cls: "reps-hb-empty-title", text: "No habits yet" });
		empty.createDiv({
			cls: "reps-hb-empty-text",
			text: `Each habit is a note in ${this.plugin.habits.folderPath()}/. Check in here or from the planner, and Reps keeps the streaks.`,
		});
		empty.createEl("button", { cls: "mod-cta", text: "New habit" }).addEventListener("click", () => this.newHabit());
	}

	// ------------------------------------------------------------ week strip

	private renderWeek(parent: HTMLElement, habits: Habit[]): void {
		const today = todayISO();
		const weekStart = this.plugin.settings.weekStart;
		const start = startOfWeek(this.date, weekStart);
		const active = habits.filter((h) => !h.archived);

		const strip = parent.createDiv("reps-hb-week");
		iconButton(strip, "chevron-left", "Previous week", () => {
			this.date = addDays(this.date, -7);
			this.render();
		});
		const days = strip.createDiv("reps-hb-days");
		for (let i = 0; i < 7; i++) {
			const day = addDays(start, i);
			const states = active.map((h) => dayState(h.rules, h.checkins, day, weekStart)).filter((s) => s.due);
			const done = states.filter((s) => s.complete).length;
			const button = days.createEl("button", { cls: "reps-hb-day" });
			button.toggleClass("is-selected", day === this.date);
			button.toggleClass("is-today", day === today);
			button.toggleClass("is-future", day > today);
			button.createDiv({ cls: "reps-hb-day-wd", text: fromISODate(day).toLocaleDateString(undefined, { weekday: "narrow" }) });
			const ring = button.createDiv("reps-hb-day-ring");
			ring.style.setProperty("--p", String(states.length ? done / states.length : 0));
			ring.createSpan({ text: String(fromISODate(day).getDate()) });
			button.setAttr("aria-label", `${fromISODate(day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}: ${done} of ${states.length} done`);
			button.addEventListener("click", () => {
				this.date = day;
				this.render();
			});
		}
		iconButton(strip, "chevron-right", "Next week", () => {
			this.date = addDays(this.date, 7);
			this.render();
		});
		if (this.date !== today) {
			strip.createEl("button", { cls: "reps-hb-today", text: "Today" }).addEventListener("click", () => {
				this.date = today;
				this.render();
			});
		}
	}

	// ------------------------------------------------------------------ list

	private renderList(parent: HTMLElement, habits: Habit[]): void {
		const weekStart = this.plugin.settings.weekStart;
		const active = habits.filter((h) => !h.archived);
		const due = active.filter((h) => dayState(h.rules, h.checkins, this.date, weekStart).due);
		const rest = active.filter((h) => !due.includes(h));
		const usesSections = new Set(due.map((h) => h.section)).size > 1 || due.some((h) => h.section !== "anytime");

		if (!due.length) {
			parent.createDiv({ cls: "reps-hb-none", text: this.date > todayISO() ? "Nothing due that day." : "Nothing due this day." });
		}
		for (const section of ["morning", "afternoon", "evening", "anytime"] as Section[]) {
			const items = due.filter((h) => h.section === section);
			if (!items.length) continue;
			if (usesSections) parent.createDiv({ cls: "reps-hb-section", text: SECTION_LABEL[section] });
			const group = parent.createDiv("reps-hb-group");
			for (const habit of items) this.renderRow(group, habit);
		}

		if (rest.length) {
			parent.createDiv({ cls: "reps-hb-section", text: "Not due" });
			const group = parent.createDiv("reps-hb-group is-muted");
			for (const habit of rest) this.renderRow(group, habit);
		}

		const archived = habits.filter((h) => h.archived);
		if (archived.length) {
			const toggle = parent.createEl("button", {
				cls: "reps-hb-archived",
				text: this.showArchived ? "Hide archived" : `Archived (${archived.length})`,
			});
			toggle.addEventListener("click", () => {
				this.showArchived = !this.showArchived;
				this.render();
			});
			if (this.showArchived) {
				const group = parent.createDiv("reps-hb-group is-muted");
				for (const habit of archived) this.renderRow(group, habit);
			}
		}
	}

	private renderRow(parent: HTMLElement, habit: Habit): void {
		const weekStart = this.plugin.settings.weekStart;
		const state = dayState(habit.rules, habit.checkins, this.date, weekStart);
		const streak = streaks(habit.rules, habit.checkins, todayISO(), weekStart);

		const row = parent.createDiv("reps-hb-row");
		row.toggleClass("is-selected", habit.path === this.selected);
		row.toggleClass("is-complete", state.complete);
		habitIcon(row, habit);

		const text = row.createDiv("reps-hb-row-text");
		text.createDiv({ cls: "reps-hb-row-name", text: habit.name });
		const meta: string[] = [describeRepeat(habit.rules.repeat)];
		if (state.weekDone !== undefined && habit.rules.repeat.kind === "weekly") {
			meta.push(`${state.weekDone}/${habit.rules.repeat.times} this week`);
		}
		if (habit.rules.goal > 1) meta.push(`${formatAmount(state.value)}/${formatAmount(habit.rules.goal)}${habit.unit ? ` ${habit.unit}` : ""}`);
		const metaEl = text.createDiv({ cls: "reps-hb-row-meta", text: meta.join(" · ") });
		if (streak.current > 0) {
			metaEl.createSpan({ cls: "reps-hb-streak", text: ` · 🔥 ${streak.current}${streak.unit === "week" ? "w" : ""}` });
		}

		if (!habit.archived && this.date <= todayISO()) {
			const date = this.date;
			checkButton(row, habit, date, (checkin) => void this.write(habit, date, checkin));
		}

		row.addEventListener("click", () => this.select(habit.path === this.selected ? undefined : habit.path));
		row.addEventListener("contextmenu", (event) => this.showMenu(event, habit, this.date));
	}

	private async write(habit: Habit, date: string, checkin: Checkin | null): Promise<void> {
		try {
			await this.plugin.habits.setCheckin(habit, date, checkin);
		} catch (error) {
			new Notice(error instanceof Error ? error.message : String(error));
		}
	}

	private showMenu(event: MouseEvent, habit: Habit, date: string): void {
		event.preventDefault();
		event.stopPropagation();
		const current = habit.checkins.get(date);
		const complete = checkinValue(current, habit.rules.goal) >= habit.rules.goal;
		const menu = new Menu();
		if (date <= todayISO()) {
			menu.addItem((item) =>
				item
					.setTitle(complete ? "Undo check-in" : "Mark done")
					.setIcon(complete ? "rotate-ccw" : "check")
					.onClick(() => this.write(habit, date, toggleCheckin(habit, date))),
			);
			if (habit.rules.goal > 1) {
				menu.addItem((item) =>
					item
						.setTitle("Set amount…")
						.setIcon("hash")
						.onClick(() =>
							new PromptModal(
								this.app,
								`${habit.name}: amount`,
								current ? formatAmount(checkinValue(current, habit.rules.goal)) : "",
								habit.unit ?? "",
								(value) => {
									const amount = Number(value.replace(",", "."));
									const next = value === "" || !(amount > 0) ? null : { date, done: false, amount, note: current?.note };
									void this.write(habit, date, next);
								},
								true,
							).open(),
						),
				);
			}
			menu.addItem((item) =>
				item
					.setTitle(current?.note ? "Edit note…" : "Add note…")
					.setIcon("message-square")
					.onClick(() =>
						new PromptModal(this.app, `${habit.name}: note`, current?.note ?? "", "How did it go?", (note) => {
							const base = current ?? { date, done: true };
							void this.write(habit, date, { ...base, date, note: note || undefined });
						}).open(),
					),
			);
			menu.addSeparator();
		}
		menu.addItem((item) =>
			item
				.setTitle("Start focus")
				.setIcon("timer")
				.onClick(() => this.plugin.startFocusOn({ text: habit.name })),
		);
		menu.addItem((item) => item.setTitle("Open note").setIcon("file-text").onClick(() => this.openNote(habit)));
		menu.addItem((item) =>
			item
				.setTitle(habit.archived ? "Unarchive" : "Archive")
				.setIcon("archive")
				.onClick(() => this.plugin.habits.setArchived(habit, !habit.archived)),
		);
		menu.showAtMouseEvent(event);
	}

	private async openNote(habit: Habit): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(habit.path);
		if (file instanceof TFile) await this.app.workspace.getLeaf("tab").openFile(file);
	}

	// ---------------------------------------------------------------- detail

	private renderDetail(panel: HTMLElement, habit: Habit): void {
		const today = todayISO();
		const weekStart = this.plugin.settings.weekStart;

		const head = panel.createDiv("reps-hb-detail-head");
		iconButton(head, "arrow-left", "Back", () => this.select(undefined)).addClass("reps-hb-back");
		habitIcon(head, habit);
		const title = head.createDiv("reps-hb-detail-title");
		title.createDiv({ cls: "reps-hb-detail-name", text: habit.name });
		const goal = habit.rules.goal > 1 ? ` · ${formatAmount(habit.rules.goal)}${habit.unit ? ` ${habit.unit}` : ""} a day` : "";
		title.createDiv({ cls: "reps-hb-row-meta", text: `${describeRepeat(habit.rules.repeat)}${goal}` });
		iconButton(head, "file-text", "Open note", () => void this.openNote(habit));
		iconButton(head, "more-horizontal", "More", () => undefined).addEventListener("click", (event) =>
			this.showMenu(event, habit, today),
		);

		const streak = streaks(habit.rules, habit.checkins, today, weekStart);
		const month = monthStats(habit.rules, habit.checkins, this.month, today);
		const unit = (n: number) => `${n} ${streak.unit}${n === 1 ? "" : "s"}`;
		const cards = panel.createDiv("reps-hb-cards");
		card(cards, unit(streak.current), "Current streak");
		card(cards, unit(streak.best), "Best streak");
		card(cards, String(totalDone(habit.rules, habit.checkins)), "Days done");
		card(
			cards,
			month.rate !== undefined ? `${Math.round(month.rate * 100)}%` : String(month.done),
			month.rate !== undefined ? "Done this month" : "Days this month",
		);

		const cal = panel.createDiv("reps-hb-cal");
		const calHead = cal.createDiv("reps-hb-cal-head");
		iconButton(calHead, "chevron-left", "Previous month", () => {
			this.month = startOfMonth(addDays(this.month, -1));
			this.render();
		});
		calHead.createDiv({
			cls: "reps-hb-cal-title",
			text: fromISODate(this.month).toLocaleDateString(undefined, { month: "long", year: "numeric" }),
		});
		iconButton(calHead, "chevron-right", "Next month", () => {
			this.month = startOfMonth(addDays(this.month, 40));
			this.render();
		});

		const grid = cal.createDiv("reps-hb-cal-grid");
		const days = monthGrid(this.month, weekStart);
		for (const day of days.slice(0, 7)) {
			grid.createDiv({ cls: "reps-hb-cal-wd", text: fromISODate(day).toLocaleDateString(undefined, { weekday: "narrow" }) });
		}
		for (const day of days) {
			const value = checkinValue(habit.checkins.get(day), habit.rules.goal);
			const cell = grid.createEl("button", { cls: "reps-hb-cal-day" });
			cell.createSpan({ text: String(fromISODate(day).getDate()) });
			cell.toggleClass("is-other", !sameMonth(day, this.month));
			cell.toggleClass("is-today", day === today);
			cell.toggleClass("is-future", day > today);
			cell.toggleClass("is-due", isDue(habit.rules, day));
			cell.toggleClass("is-complete", value >= habit.rules.goal);
			cell.toggleClass("is-partial", value > 0 && value < habit.rules.goal);
			cell.style.setProperty("--p", String(Math.min(1, value / habit.rules.goal)));
			if (day <= today) {
				cell.addEventListener("click", () => void this.write(habit, day, toggleCheckin(habit, day)));
				cell.addEventListener("contextmenu", (event) => this.showMenu(event, habit, day));
			} else {
				cell.disabled = true;
			}
		}

		const notes = Array.from(habit.checkins.values())
			.filter((c) => c.note)
			.sort((a, b) => b.date.localeCompare(a.date))
			.slice(0, NOTE_LIMIT);
		if (notes.length) {
			panel.createDiv({ cls: "reps-hb-section", text: "Notes" });
			const list = panel.createDiv("reps-hb-notes");
			for (const c of notes) {
				const row = list.createDiv("reps-hb-note");
				row.createSpan({
					cls: "reps-hb-note-date",
					text: fromISODate(c.date).toLocaleDateString(undefined, { day: "numeric", month: "short" }),
				});
				row.createSpan({ cls: "reps-hb-note-text", text: c.note ?? "" });
			}
		}
	}
}

/** The round check button; amount habits fill a ring as they count up. */
export function checkButton(
	parent: HTMLElement,
	habit: Habit,
	date: string,
	onTap: (checkin: Checkin | null) => void,
): HTMLElement {
	const goal = habit.rules.goal;
	const value = checkinValue(habit.checkins.get(date), goal);
	const complete = value >= goal;
	const check = parent.createEl("button", {
		cls: "reps-hb-check",
		attr: { "aria-label": complete ? `Undo ${habit.name}` : goal > 1 ? `Add one to ${habit.name}` : `Done: ${habit.name}` },
	});
	check.toggleClass("is-complete", complete);
	check.style.setProperty("--p", String(Math.min(1, value / goal)));
	if (complete) setIcon(check, "check");
	else if (goal > 1) check.createSpan({ text: value ? formatAmount(value) : "+" });
	check.addEventListener("click", (event) => {
		event.stopPropagation();
		onTap(tapCheckin(habit, date));
	});
	return check;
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

export function habitIcon(parent: HTMLElement, habit: Habit): HTMLElement {
	const el = parent.createDiv({ cls: "reps-hb-icon", text: habit.icon ?? habit.name.slice(0, 1).toUpperCase() });
	el.toggleClass("is-letter", !habit.icon);
	return el;
}

function card(parent: HTMLElement, value: string, label: string): void {
	const el = parent.createDiv("reps-hb-card");
	el.createDiv({ cls: "reps-hb-card-value", text: value });
	el.createDiv({ cls: "reps-hb-card-label", text: label });
}

export function formatAmount(n: number): string {
	return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}
