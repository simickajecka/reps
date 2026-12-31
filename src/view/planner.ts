import { ItemView, Menu, Notice, Platform, Scope, TFile, WorkspaceLeaf, setIcon, type ViewStateResult } from "obsidian";
import {
	addDays,
	dateSpan,
	dayLabel,
	daysInView,
	daysLabel,
	fromISODate,
	monthGrid,
	sameMonth,
	shiftDays,
	stepAnchor,
	todayISO,
	type Place,
	type ViewMode,
} from "../dates";
import { byDeadline, closeDeadlines, dueLabel, urgency } from "../deadlines";
import type RepsPlugin from "../main";
import { EditTaskModal } from "../edit-modal";
import { type FocusRecord, parseRecords } from "../focus/log";
import { currentGoals, goalYear, goalsOf, readGoal, timeLeft, workLabel, workOn } from "../goals";
import { YearGoalsModal } from "../goals-modal";
import { inboxFilePath } from "../inbox";
import { type Priority, withTaskTag } from "../parser";
import { unsorted } from "../sort";
import { applyEdit, setDateField, setPriority, setTime, toggleDone } from "../tasks/line";
import type { TaskRef } from "../tasks/store";
import { displayText } from "../text";
import { dayState } from "../habits/schedule";
import { checkButton, habitIcon } from "../habits/view";
import { onDragSelect, swallowNextClick } from "./drag-select";
import {
	DAY_MINUTES,
	DRAG_SNAP,
	type PlacedItem,
	SLOT_SNAP,
	barsThatFit,
	draggedRange,
	fromMinutes,
	layoutDay,
	monthOnLine,
	namesOut,
	pulledZoom,
	restingZoom,
	snap,
	toMinutes,
} from "./layout";
import { onPinch } from "./pinch";
import { SwipeSteps } from "./swipe";
import { Ticker } from "./ticker";
import { WhenShown } from "./when-shown";

export const PLANNER_VIEW = "reps-planner";

type WeekLayout = "timeline" | "grid";
type YearMode = "year" | "5year";

/** Pixels per hour in the time grid. Keep in step with --reps-hour in styles.css. */
const HOUR_HEIGHT = 48;
/** What stands for a whole day in each view, for picking days. */
const DAY_CELLS = ".reps-cell, .reps-gw-cell[data-day], .reps-tl-day, .reps-tl-allday, .reps-year-day";
/** Tasks shown per day in Month when there's no height to go by. */
const MONTH_CELL_LIMIT = 3;
/** Overdue tasks shown. More than this only makes the planner slow. */
const OVERDUE_LIMIT = 100;
/** Moving more tasks than this at once asks first, because it can't be undone. */
const MOVE_WITHOUT_ASKING = 20;
/** The lists above the calendar that scroll on their own. */
const STRIPS = [".reps-goals-strip", ".reps-deadlines-list", ".reps-habit-chips", ".reps-overdue-list"];
/** Days with this many tasks or more get the strongest tint in Year. */
const YEAR_FULL_DAY = 4;
const DOUBLE_CLICK_MS = 500;
/** How long a tap on a year waits for a second one before it opens the year. */
const DOUBLE_TAP_MS = 300;
/** Sliding this far to the side of the five-year line means no month. */
const CANCEL_PX = 160;
/** Zooming in, months come out one after the other, up to this many away from the fingers. */
const WAVE_MONTHS = 18;
const SETTLE_MS = 320;
const ROMAN_MONTHS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const MORNING = 8 * 60;

const MODES: { mode: ViewMode; label: string }[] = [
	{ mode: "day", label: "Day" },
	{ mode: "3day", label: "3 days" },
	{ mode: "week", label: "Week" },
	{ mode: "month", label: "Month" },
	{ mode: "year", label: "Year" },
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

interface PlannerState {
	mode?: ViewMode;
	tag?: string;
	showDone?: boolean;
	weekLayout?: WeekLayout;
	yearMode?: YearMode;
}

export class PlannerView extends ItemView {
	private mode: ViewMode;
	private anchor = todayISO();
	private today = todayISO();
	/** First day of the week view when it was swiped off the usual start of the week. */
	private weekFrom: string | undefined;
	private readonly daySwipe = new SwipeSteps();
	private readonly pageSwipe = new SwipeSteps();
	/** What the Year button opens. A double-click on it switches. */
	private yearMode: YearMode = "year";
	private yearClickedAt = -Infinity;
	private readonly ticker = new Ticker();
	/** The year tapped once, while a second tap can still come. */
	private tappedYear: string | undefined;
	/** How far the five-year line is stretched. 1 shows all of it. */
	private lineZoom = 1;
	private yearTapTimer: number | undefined;
	private focusRecords: FocusRecord[] = [];
	private tag = "";
	private showDone = false;
	private weekLayout: WeekLayout = "timeline";
	private draggedId: string | null = null;
	private suppressClick = false;
	private selecting = false;
	/** Picked days, waiting for a task. */
	private selectedDays = new Set<string>();
	/** Stops waiting for Ctrl/Cmd to be let go; set only while waiting. */
	private stopWaiting?: () => void;
	private releasedInDrag = false;
	private renderTimer: number | undefined;
	private lastLayout = "";
	private readonly shown = new WhenShown(this.contentEl, () => this.refresh());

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
		return {
			...super.getState(),
			mode: this.mode,
			tag: this.tag,
			showDone: this.showDone,
			weekLayout: this.weekLayout,
			yearMode: this.yearMode,
		};
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const saved = (state ?? {}) as PlannerState;
		if (saved.mode === "5year" || MODES.some((m) => m.mode === saved.mode)) this.mode = saved.mode ?? this.mode;
		if (typeof saved.tag === "string") this.tag = saved.tag;
		if (typeof saved.showDone === "boolean") this.showDone = saved.showDone;
		if (saved.weekLayout === "grid" || saved.weekLayout === "timeline") this.weekLayout = saved.weekLayout;
		if (saved.yearMode === "year" || saved.yearMode === "5year") this.yearMode = saved.yearMode;
		await super.setState(state, result);
		this.refresh();
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass("reps-planner");
		this.register(() => this.shown.stop());
		this.addAction("target", "Open habits", () => void this.plugin.openHabits());
		this.plugin.addFocusAction(this);
		this.scope = new Scope(this.app.scope);
		this.scope.register([], "Escape", () => {
			// A drag in progress handles Escape itself.
			if (this.selecting) return;
			if (this.selectedDays.size) this.selectDays([]);
			// Obsidian would go back to the last note, and one Escape too many shouldn't leave the planner.
			return false;
		});
		// Clicking beside the days lets go of the picked ones.
		this.contentEl.addEventListener("click", (event) => {
			const target = event.target as HTMLElement;
			if (!this.selectedDays.size || target.closest(`${DAY_CELLS}, .reps-select-bar, button, select`)) return;
			this.selectDays([]);
		});
		this.contentEl.addEventListener("wheel", (event) => this.onWheel(event), { passive: false });
		this.registerEvent(this.plugin.store.on("changed", () => this.scheduleRefresh()));
		this.registerEvent(this.plugin.habits.on("changed", () => this.scheduleRefresh()));
		const onFile = (file: { path: string }) => {
			if (file.path === this.plugin.focusLogFile()) void this.loadFocus();
		};
		this.registerEvent(this.app.vault.on("modify", onFile));
		this.registerEvent(this.app.vault.on("create", onFile));
		this.registerEvent(this.app.vault.on("delete", onFile));
		// After a start of Obsidian its notes can only be read once it's ready.
		this.app.workspace.onLayoutReady(() => void this.loadFocus());
		// Keep "today" and the now line current.
		this.registerInterval(window.setInterval(() => this.scheduleRefresh(), 5 * 60 * 1000));
		// Phones pause Obsidian in the background, so it can be another day when it's back.
		this.registerDomEvent(this.contentEl.doc, "visibilitychange", () => this.scheduleRefresh());
		this.refresh();
	}

	onResize(): void {
		super.onResize();
		// The number of tasks shown per day depends on the height.
		if (this.mode === "month") this.scheduleRefresh();
	}

	async onClose(): Promise<void> {
		this.stopWaiting?.();
		this.ticker.close();
		this.forgetYearTap();
		window.clearTimeout(this.renderTimer);
	}

	/** Focus time counts as work on the year's goals. */
	private async loadFocus(): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(this.plugin.focusLogFile());
		this.focusRecords = file instanceof TFile ? parseRecords(await this.app.vault.cachedRead(file)) : [];
		this.scheduleRefresh();
	}

	refresh(): void {
		if (this.mode === "year" || this.mode === "5year") this.yearMode = this.mode;
		if (!this.shown.ready()) return;
		const root = this.contentEl;
		const oldBody = root.querySelector(".reps-body");
		const scroll = oldBody ? { top: oldBody.scrollTop, left: oldBody.scrollLeft } : null;
		const strips = STRIPS.map((strip) => {
			const el = root.querySelector(strip);
			return { strip, top: el?.scrollTop ?? 0, left: el?.scrollLeft ?? 0 };
		});

		root.empty();
		root.setAttr("data-mode", this.mode);

		const today = todayISO();
		this.rollDay(today);
		const days = daysInView(this.mode, this.place(), this.plugin.settings.weekStart);
		const tasks = this.filtered(this.plugin.store.all());
		const layout = this.mode === "week" ? `week-${this.weekLayout}` : this.mode;

		this.renderHeader(root, days);
		if (this.mode === "week") this.renderGoals(root, days, today);
		if (!this.isOverview() && days.includes(today)) {
			this.renderDeadlines(root, tasks, today);
			if (this.plugin.settings.showHabitsInPlanner) this.renderHabits(root, today);
			this.renderOverdue(root, tasks, today);
		}

		if (this.mode === "5year") this.renderFiveYears(root, days, today);
		else if (this.mode === "year") this.renderYear(root, days, tasks, today);
		else if (this.mode === "month") this.renderMonth(root, days, tasks, today);
		else if (layout === "week-grid") this.renderGridWeek(root, days, tasks, today);
		else this.renderTimeline(root, days, tasks, today);
		this.showSelection();

		for (const { strip, top, left } of strips) {
			if (top || left) root.querySelector(strip)?.scrollTo({ top, left, behavior: "instant" });
		}
		const body = root.querySelector(".reps-body");
		if (body && scroll && layout === this.lastLayout) {
			body.scrollTop = scroll.top;
			body.scrollLeft = scroll.left;
		} else if (body && root.querySelector(".reps-tl")) {
			body.scrollTop = this.firstScroll(days, tasks);
		} else if (body) {
			// A pane too low for the whole year opens on the current month.
			const month = root.querySelector(".reps-year-month.is-current");
			if (month) body.scrollTop = month.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
		}
		this.lastLayout = layout;
	}

	/** Follows midnight when the view was left on today. */
	private rollDay(today: string): void {
		if (today === this.today) return;
		if (this.anchor === this.today) {
			this.anchor = today;
			if (this.weekFrom && today > addDays(this.weekFrom, 6)) this.weekFrom = undefined;
		}
		this.today = today;
	}

	/** From Month up it's the calendar alone, without today's habits and overdue tasks. */
	private isOverview(): boolean {
		return this.mode === "month" || this.mode === "year" || this.mode === "5year";
	}

	private scheduleRefresh(): void {
		window.clearTimeout(this.renderTimer);
		this.renderTimer = window.setTimeout(() => {
			// Redrawing would drop the selection being dragged.
			if (this.selecting) this.scheduleRefresh();
			else this.refresh();
		}, 80);
	}

	/**
	 * Two fingers on a trackpad: sideways moves the days by one. Up or down turns
	 * to the next month or year, or to the next 7 days in the week with the mini
	 * month.
	 */
	private onWheel(event: WheelEvent): void {
		const body = (event.target as HTMLElement).closest(".reps-body");
		// Ctrl with the wheel zooms, and so does a pinch, unless Ctrl is held to pick days.
		if (!body || (event.ctrlKey && !this.stopWaiting)) return;
		const { deltaX, deltaY, timeStamp } = event;
		const overview = this.isOverview();
		// The other views scroll through the hours, and five years stay where they are.
		const turns =
			this.mode === "month" || this.mode === "year" || (this.mode === "week" && this.weekLayout === "grid");
		// A page too tall for the pane scrolls to its edge first.
		const scrolls = turns && !this.pageSwipe.hasStepped(timeStamp) && canScroll(body, deltaY);

		// One swipe goes one way: once it moved the days it can't turn the page too.
		let page: -1 | 0 | 1 = 0;
		let day: -1 | 0 | 1 = 0;
		if (scrolls || this.daySwipe.hasStepped(timeStamp)) this.pageSwipe.skip(timeStamp);
		else if (turns) page = this.pageSwipe.feed(deltaY, deltaX, timeStamp);
		if (this.pageSwipe.hasStepped(timeStamp)) this.daySwipe.skip(timeStamp);
		else if (!overview) day = this.daySwipe.feed(deltaX, deltaY, timeStamp);

		const upright = Math.abs(deltaY) > Math.abs(deltaX);
		if (upright ? turns && !scrolls : !overview) event.preventDefault();
		// Redrawing would drop whatever is being dragged.
		if (this.selecting || this.contentEl.querySelector(".is-moving, .is-dragging")) return;

		if (page) {
			this.stepView(page);
			this.contentEl
				.querySelector(".reps-month-grid, .reps-year-grid, .reps-gw")
				?.addClass(page > 0 ? "is-next" : "is-previous");
		} else if (day) {
			const place = shiftDays(this.mode, this.place(), this.plugin.settings.weekStart, day);
			this.anchor = place.anchor;
			this.weekFrom = place.weekFrom;
			this.refresh();
			this.contentEl.querySelector(".reps-tl")?.addClass(day > 0 ? "is-next" : "is-previous");
		}
	}

	/** Five years are always this one and the next four. */
	private place(): Place {
		return { anchor: this.mode === "5year" ? todayISO() : this.anchor, weekFrom: this.weekFrom };
	}

	/** Moves a whole view back or forward. A swiped week keeps its first day of the week. */
	private stepView(direction: 1 | -1): void {
		if (this.mode === "5year") return;
		this.anchor = stepAnchor(this.mode, this.anchor, direction);
		if (this.weekFrom) this.weekFrom = addDays(this.weekFrom, 7 * direction);
		this.refresh();
	}

	/** Shows the view around a day, with the week back on its usual start. */
	private goTo(day: string): void {
		this.anchor = day;
		this.weekFrom = undefined;
		this.refresh();
	}

	private setMode(mode: ViewMode): void {
		this.forgetYearTap();
		this.lineZoom = 1;
		this.mode = mode;
		this.weekFrom = undefined;
		this.selectedDays.clear();
		this.refresh();
		this.app.workspace.requestSaveLayout();
	}

	/** Opens the time grid at 08:00, or earlier if a task starts earlier. */
	private firstScroll(days: string[], tasks: TaskRef[]): number {
		const shown = new Set(days);
		let earliest = MORNING;
		for (const ref of tasks) {
			const day = placeDate(ref);
			if (day && shown.has(day) && ref.task.startTime) earliest = Math.min(earliest, toMinutes(ref.task.startTime));
		}
		return Math.max(0, (earliest / 60) * HOUR_HEIGHT - 12);
	}

	// ---------------------------------------------------------------- header

	private renderHeader(root: HTMLElement, days: string[]): void {
		const head = root.createDiv("reps-head");

		const top = head.createDiv("reps-head-top");
		const left = top.createDiv("reps-head-side");
		if (this.mode === "week") {
			const grid = this.weekLayout === "grid";
			iconButton(left, grid ? "columns-3" : "layout-grid", grid ? "Timeline layout" : "Grid layout", () => {
				this.weekLayout = grid ? "timeline" : "grid";
				this.refresh();
				this.app.workspace.requestSaveLayout();
			});
		}

		const waiting = unsorted(this.plugin.store.all(), inboxFilePath(this.plugin.settings.inboxPath)).length;
		if (waiting) {
			const label = `Sort inbox: ${waiting} ${waiting === 1 ? "task" : "tasks"} without a day`;
			const sort = iconButton(left, "inbox", label, () => this.plugin.openSortInbox());
			sort.addClass("reps-inbox-btn");
			sort.createSpan({ cls: "reps-inbox-count", text: String(waiting) });
		}

		const title = top.createDiv("reps-title");
		title.createSpan({ cls: "reps-title-long", text: this.title(days, "long") });
		title.createSpan({ cls: "reps-title-short", text: this.title(days, "short") });

		const right = top.createDiv("reps-head-side reps-head-right");
		iconButton(right, "chevron-left", "Previous", () => this.stepView(-1));
		right
			.createEl("button", { cls: "reps-today-btn", text: "Today" })
			.addEventListener("click", () => this.goTo(todayISO()));
		iconButton(right, "chevron-right", "Next", () => this.stepView(1));

		const bar = head.createDiv("reps-head-bar");
		const seg = bar.createDiv("reps-seg");
		for (const { mode, label } of MODES) {
			const button = seg.createEl("button", { text: label });
			button.toggleClass("is-active", mode === this.mode || (mode === "year" && this.mode === "5year"));
			if (mode === "year") {
				const five = this.yearMode === "5year";
				if (five) button.setText("5-year");
				button.setAttr("aria-label", five ? "5-year (double-click for one year)" : "Year (double-click for 5 years)");
				button.addEventListener("click", (event) => this.onYearClick(event));
			} else {
				button.addEventListener("click", () => this.setMode(mode));
			}
		}

		const tools = bar.createDiv("reps-tools");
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
			if (this.selectedDays.size) {
				this.writeOnSelectedDays();
				return;
			}
			const today = todayISO();
			this.plugin.openQuickAdd("", { date: days.includes(today) || this.isOverview() ? today : days[0] });
		});
	}

	/** Each click redraws the button, so the browser's own double-click can't be relied on. */
	private onYearClick(event: MouseEvent): void {
		this.ticker.unlock();
		const twice = event.timeStamp - this.yearClickedAt < DOUBLE_CLICK_MS;
		this.yearClickedAt = twice ? -Infinity : event.timeStamp;
		const other = this.yearMode === "year" ? "5year" : "year";
		this.setMode(twice ? other : this.yearMode);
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

	/** The short form is for narrow panes. One month on its own always fits in full. */
	private title(days: string[], length: "long" | "short"): string {
		if (this.mode === "day") {
			return fromISODate(days[0]).toLocaleDateString(undefined, {
				weekday: length,
				day: "numeric",
				month: length,
				year: "numeric",
			});
		}
		if (this.mode === "year") return yearName(days[0]);
		if (this.mode === "5year") return `${yearName(days[0])} – ${yearName(days[days.length - 1])}`;
		const focus = this.mode === "month" ? [this.anchor] : [days[0], days[days.length - 1]];
		const first = fromISODate(focus[0]);
		const last = fromISODate(focus[focus.length - 1]);
		const monthYear = (d: Date, month = length) => d.toLocaleDateString(undefined, { month, year: "numeric" });
		if (first.getMonth() === last.getMonth()) return monthYear(last, "long");
		const sameYear = first.getFullYear() === last.getFullYear();
		return `${sameYear ? first.toLocaleDateString(undefined, { month: length }) : monthYear(first)} – ${monthYear(last)}`;
	}

	// ----------------------------------------------------------------- goals

	/** The year's goals above the week, with what this week does for each. */
	private renderGoals(root: HTMLElement, days: string[], today: string): void {
		const from = days.includes(today) ? today : days[0];
		const all = this.plugin.store.all();
		const goals = currentGoals(all, from.slice(0, 4));
		const year = goals.length ? goalYear(goals[0].path) : undefined;
		if (!year) return;

		const strip = root.createDiv("reps-goals");
		const label = strip.createEl("button", { cls: "reps-goals-label", attr: { "aria-label": `Edit the goals for ${year}` } });
		label.createSpan({ text: "Goals" });
		label.createSpan({ cls: "reps-count", text: year });
		label.addEventListener("click", () => this.editGoals(year));

		const list = strip.createDiv("reps-goals-strip");
		const items = goals.map((ref) => {
			const goal = readGoal(ref.task, this.plugin.settings.taskTag);
			return { ref, goal, work: workLabel(workOn(goal, days, all, this.focusRecords)) };
		});
		// A goal nothing is planned for comes first.
		for (const { ref, goal, work } of items.sort((a, b) => Number(a.work !== "") - Number(b.work !== ""))) {
			const item = list.createDiv("reps-goal");
			item.toggleClass("is-idle", !work);
			const check = item.createDiv({
				cls: "reps-check",
				attr: { role: "checkbox", "aria-checked": "false", "aria-label": "Reached" },
			});
			check.addEventListener("click", (event) => {
				event.stopPropagation();
				void this.toggle(ref);
			});

			const text = item.createDiv("reps-goal-text");
			text.createDiv({ cls: "reps-goal-name", text: displayText(goal.text) });
			const facts = text.createDiv("reps-goal-facts");
			if (goal.deadline) {
				const left = timeLeft(from, goal.deadline);
				facts.createSpan({ text: left }).toggleClass("reps-goal-late", goal.deadline < from);
			}
			if (goal.tag) {
				facts.createSpan({ cls: "reps-goal-work", text: work || "Nothing planned" });
				iconButton(item, "plus", `Add a task for this goal (${goal.tag})`, () =>
					this.plugin.openQuickAdd(`${goal.tag} `, { date: from }),
				);
			}
			item.addEventListener("click", () => this.editGoals(year));
		}
	}

	private editGoals(year: string): void {
		const { taskTag, addCreatedDate } = this.plugin.settings;
		const created = addCreatedDate ? todayISO() : undefined;
		new YearGoalsModal(this.app, this.plugin.store, year, { taskTag, created }).open();
	}

	// ------------------------------------------------------------- deadlines

	/** What's due in the next days, wherever it's planned. */
	private renderDeadlines(root: HTMLElement, tasks: TaskRef[], today: string): void {
		// In the week the year's goals already have their own strip.
		const close = closeDeadlines(tasks, today).filter((ref) => this.mode !== "week" || !goalYear(ref.path));
		if (!close.length) return;

		const strip = root.createDiv("reps-deadlines");
		const head = strip.createDiv("reps-deadlines-label");
		head.createSpan({ text: "Deadlines" });
		head.createSpan({ cls: "reps-count", text: String(close.length) });
		const list = strip.createDiv("reps-deadlines-list");
		for (const ref of close) this.renderBar(list, ref, { check: true, plan: true });
	}

	// ---------------------------------------------------------------- habits

	private renderHabits(root: HTMLElement, today: string): void {
		const weekStart = this.plugin.settings.weekStart;
		const habits = this.plugin.habits.active().filter((h) => dayState(h.rules, h.checkins, today, weekStart).due);
		if (!habits.length) return;

		const done = habits.filter((h) => dayState(h.rules, h.checkins, today, weekStart).complete).length;
		const strip = root.createDiv("reps-habit-strip");
		const label = strip.createEl("button", { cls: "reps-habit-strip-label" });
		label.createSpan({ text: "Habits" });
		label.createSpan({ cls: "reps-count", text: `${done}/${habits.length}` });
		label.addEventListener("click", () => void this.plugin.openHabits());

		const list = strip.createDiv("reps-habit-chips");
		for (const habit of habits) {
			const chip = list.createDiv("reps-habit-chip");
			chip.toggleClass("is-complete", dayState(habit.rules, habit.checkins, today, weekStart).complete);
			checkButton(chip, habit, today, (checkin) => {
				this.plugin.habits.setCheckin(habit, today, checkin).catch((error) => new Notice(String(error)));
			});
			habitIcon(chip, habit);
			chip.createSpan({ cls: "reps-habit-chip-name", text: habit.name });
			chip.addEventListener("click", () => void this.plugin.openHabits(habit.path));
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
		const moveAll = async () => {
			for (const ref of overdue) await this.moveToDay(ref, today, false);
		};
		let sure = overdue.length <= MOVE_WITHOUT_ASKING;
		const move = head.createEl("button", { cls: "reps-link-btn", text: "Move all to today" });
		move.addEventListener("click", () => {
			if (sure) return void moveAll();
			sure = true;
			move.setText(`Move ${overdue.length} tasks?`);
		});

		const list = box.createDiv("reps-overdue-list");
		for (const ref of overdue.slice(0, OVERDUE_LIMIT)) this.renderBar(list, ref, { check: true, date: true });
		if (overdue.length > OVERDUE_LIMIT) list.createDiv({ cls: "reps-overdue-more", text: `+${overdue.length - OVERDUE_LIMIT} more` });
	}

	// ------------------------------------------------------------ time grid

	private renderTimeline(root: HTMLElement, days: string[], tasks: TaskRef[], today: string): void {
		const byDay = groupByDay(tasks);
		const body = root.createDiv({ cls: "reps-body reps-timeline" });
		const grid = body.createDiv({ cls: `reps-tl reps-days-${days.length}` });
		const roomy = days.length <= 3;

		grid.createDiv("reps-tl-corner");
		for (const day of days) {
			const cell = grid.createDiv("reps-tl-day");
			cell.setAttr("data-day", day);
			cell.toggleClass("is-today", day === today);
			cell.toggleClass("is-past", day < today);
			markSunday(cell.createDiv({ cls: "reps-tl-wd", text: roomy ? weekday(day) : weekdayLetter(day) }), day);
			markSunday(cell.createDiv({ cls: "reps-tl-num", text: String(fromISODate(day).getDate()) }), day);
			if (days.length > 1) {
				cell.addEventListener("click", () => {
					this.anchor = day;
					this.setMode("day");
				});
			}
		}

		grid.createDiv({ cls: "reps-tl-allday-label", text: "All day" });
		for (const day of days) {
			const cell = grid.createDiv("reps-tl-allday");
			cell.setAttr("data-day", day);
			this.makeDayDropTarget(cell, day, true);
			for (const ref of sortTasks((byDay.get(day) ?? []).filter((r) => !r.task.startTime))) {
				this.renderBar(cell, ref, { check: true });
			}
		}

		const hours = grid.createDiv("reps-tl-hours");
		for (let hour = 0; hour < 24; hour++) {
			const slot = hours.createDiv("reps-tl-hour");
			if (hour > 0) slot.createSpan({ text: String(hour).padStart(2, "0") });
		}

		for (const day of days) {
			const col = grid.createDiv("reps-tl-col");
			col.setAttr("data-day", day);
			col.toggleClass("is-today", day === today);
			col.toggleClass("is-past", day < today);

			const timed = (byDay.get(day) ?? []).filter((ref) => ref.task.startTime);
			const items = new Map(timed.map((ref) => [ref.id, ref]));
			for (const placed of layoutDay(timed.map((ref) => this.span(ref)))) {
				const ref = items.get(placed.id);
				if (ref) this.renderBlock(col, ref, placed);
			}

			if (day === today) {
				const now = new Date();
				const line = col.createDiv("reps-now");
				line.style.top = `${minutesToPx(now.getHours() * 60 + now.getMinutes())}px`;
			}

			col.addEventListener("click", (event) => {
				if (event.target !== col || this.suppressClick) return;
				const start = Math.floor(minutesAt(col, event) / SLOT_SNAP) * SLOT_SNAP;
				const end = Math.min(start + this.plugin.settings.defaultDuration, DAY_MINUTES);
				this.writeInSlots(new Map([[day, this.addSlot(col, start, end)]]), start, end);
			});
			this.makeTimeDropTarget(col, day);
		}
		const cols = Array.from(grid.querySelectorAll<HTMLElement>(".reps-tl-col"));
		for (const col of cols) this.makeHourSelect(col, cols, body);
		if (days.length > 1) this.makeDaySelect(grid);
	}

	/**
	 * Drag over empty hours to pick a time, then write the task for it. Dragging
	 * sideways picks the same hours on every day in between.
	 */
	private makeHourSelect(col: HTMLElement, cols: HTMLElement[], body: HTMLElement): void {
		let pressed = 0;
		let range = { start: 0, end: 0 };
		let slots = new Map<string, HTMLElement>();
		onDragSelect(col, {
			scroller: body,
			accepts: (press) => press.target === col,
			start: (press) => {
				this.selecting = true;
				pressed = minutesAt(col, press);
				slots = new Map();
			},
			move: (event) => {
				const days = dateSpan(dayOf(col), dayOf(nearest(cols, event)));
				const flatLength = days.length > 1 ? this.plugin.settings.defaultDuration : undefined;
				range = draggedRange(pressed, minutesAt(col, event), flatLength);
				for (const other of cols) {
					const day = dayOf(other);
					const slot = slots.get(day);
					if (!days.includes(day)) {
						slot?.remove();
						slots.delete(day);
					} else if (slot) {
						positionBlock(slot, range.start, range.end);
						slot.setText(rangeLabel(range.start, range.end));
					} else {
						slots.set(day, this.addSlot(other, range.start, range.end));
					}
				}
			},
			end: (cancelled) => {
				this.selecting = false;
				if (cancelled) for (const slot of slots.values()) slot.remove();
				else this.writeInSlots(slots, range.start, range.end);
			},
		});
	}

	private addSlot(col: HTMLElement, start: number, end: number): HTMLElement {
		const slot = col.createDiv({ cls: "reps-slot", text: rangeLabel(start, end) });
		positionBlock(slot, start, end);
		return slot;
	}

	/** Opens the task box for a time picked on one or more days. The slots stay marked until it closes. */
	private writeInSlots(slots: Map<string, HTMLElement>, start: number, end: number): void {
		const days = Array.from(slots.keys()).sort();
		const picked = { startTime: fromMinutes(start), endTime: fromMinutes(end) };
		this.plugin.openQuickAdd("", days.length > 1 ? { ...picked, dates: days } : { ...picked, date: days[0] }, () => {
			for (const slot of slots.values()) slot.remove();
		});
	}

	private span(ref: TaskRef): { id: string; start: number; end: number } {
		const start = toMinutes(ref.task.startTime ?? "00:00");
		let end = ref.task.endTime ? toMinutes(ref.task.endTime) : start + this.plugin.settings.defaultDuration;
		// "23:00 - 01:00" runs past midnight.
		if (end <= start) end = DAY_MINUTES;
		return { id: ref.id, start, end: Math.min(end, DAY_MINUTES) };
	}

	private renderBlock(col: HTMLElement, ref: TaskRef, placed: PlacedItem): void {
		const block = col.createDiv({ cls: `reps-block reps-prio-${ref.task.priority ?? "none"}` });
		block.toggleClass("is-done", isDone(ref));
		positionBlock(block, placed.start, placed.end);
		block.style.left = `calc(${(placed.lane / placed.lanes) * 100}% + 2px)`;
		block.style.width = `calc(${100 / placed.lanes}% - 4px)`;
		if (placed.end - placed.start <= 30) block.addClass("is-short");

		this.addCheck(block, ref);
		block.createDiv({ cls: "reps-block-title", text: displayText(ref.task.text) });
		const time = block.createDiv({ cls: "reps-block-time", text: rangeLabel(placed.start, placed.end) });
		addDue(block, ref);

		block.addEventListener("click", (event) => {
			event.stopPropagation();
			if (!this.suppressClick) this.editTask(ref);
		});
		block.addEventListener("contextmenu", (event) => this.showTaskMenu(event, ref));

		if (Platform.isMobile) return;
		const handle = block.createDiv("reps-block-resize");
		block.addEventListener("pointerdown", (event) => this.dragBlock(event, ref, block, time, placed, "move"));
		handle.addEventListener("pointerdown", (event) => {
			event.stopPropagation();
			this.dragBlock(event, ref, block, time, placed, "resize");
		});
	}

	/** Moves a block across days and times, or resizes it, then writes the result. */
	private dragBlock(
		event: PointerEvent,
		ref: TaskRef,
		block: HTMLElement,
		timeEl: HTMLElement,
		placed: PlacedItem,
		kind: "move" | "resize",
	): void {
		if (event.button !== 0) return;
		event.preventDefault();

		const win = block.win;
		const cols = Array.from(this.contentEl.querySelectorAll<HTMLElement>(".reps-tl-col"));
		const originX = event.clientX;
		const originY = event.clientY;
		const grab = pxToMinutes(event.clientY - block.getBoundingClientRect().top);
		const length = placed.end - placed.start;
		let day = placeDate(ref) ?? "";
		let start = placed.start;
		let end = placed.end;
		let active = false;

		const onMove = (move: PointerEvent) => {
			if (!active) {
				if (Math.abs(move.clientX - originX) + Math.abs(move.clientY - originY) < 5) return;
				active = true;
				block.addClass("is-moving");
				// It leaves its lane and takes the whole width of the day.
				block.style.removeProperty("left");
				block.style.removeProperty("width");
			}
			if (kind === "move") {
				const col =
					cols.find((c) => {
						const r = c.getBoundingClientRect();
						return move.clientX >= r.left && move.clientX < r.right;
					}) ?? (block.parentElement as HTMLElement);
				if (col !== block.parentElement) col.appendChild(block);
				day = col.getAttr("data-day") ?? day;
				const top = col.getBoundingClientRect().top;
				start = clamp(snap(pxToMinutes(move.clientY - top) - grab, DRAG_SNAP), 0, DAY_MINUTES - length);
				end = start + length;
			} else {
				const top = (block.parentElement as HTMLElement).getBoundingClientRect().top;
				end = clamp(snap(pxToMinutes(move.clientY - top), DRAG_SNAP), start + DRAG_SNAP, DAY_MINUTES);
			}
			positionBlock(block, start, end);
			timeEl.setText(rangeLabel(start, end));
		};

		const stop = () => {
			win.removeEventListener("pointermove", onMove);
			win.removeEventListener("pointerup", onUp);
			win.removeEventListener("pointercancel", onCancel);
			win.removeEventListener("keydown", onKey, true);
		};
		const onCancel = () => {
			stop();
			if (active) this.refresh();
		};
		const onKey = (key: KeyboardEvent) => {
			if (!active || key.key !== "Escape") return;
			key.preventDefault();
			key.stopImmediatePropagation();
			swallowNextClick(win);
			onCancel();
		};
		const onUp = () => {
			stop();
			if (!active) return;

			block.removeClass("is-moving");
			this.suppressClick = true;
			win.setTimeout(() => (this.suppressClick = false), 0);
			const oldDay = placeDate(ref);
			if (day === oldDay && start === placed.start && end === placed.end) {
				this.refresh();
				return;
			}
			const keepEnd = kind === "resize" || ref.task.endTime !== undefined;
			void this.write(ref, (line) => {
				let next = setTime(line, fromMinutes(start), keepEnd ? fromMinutes(end) : null);
				if (day && day !== oldDay) next = setDateField(next, "scheduled", day);
				return next;
			});
		};

		win.addEventListener("pointermove", onMove);
		win.addEventListener("pointerup", onUp);
		win.addEventListener("pointercancel", onCancel);
		win.addEventListener("keydown", onKey, true);
	}

	// ------------------------------------------------------------ grid week

	private renderGridWeek(root: HTMLElement, days: string[], tasks: TaskRef[], today: string): void {
		const byDay = groupByDay(tasks);
		const body = root.createDiv("reps-body reps-gw");

		this.renderMiniMonth(body.createDiv("reps-gw-cell reps-gw-mini"), days, tasks, today);

		for (const day of days) {
			const cell = body.createDiv("reps-gw-cell");
			cell.setAttr("data-day", day);
			cell.toggleClass("is-today", day === today);
			cell.toggleClass("is-past", day < today);
			this.makeDayDropTarget(cell, day, false);

			const head = cell.createDiv("reps-gw-head");
			iconButton(head, "plus", "Add task", () => this.plugin.openQuickAdd("", { date: day, picked: true })).addClass("reps-gw-add");
			const label = head.createDiv("reps-gw-label");
			markSunday(label.createSpan({ cls: "reps-gw-wd", text: relativeDay(day, today) ?? weekday(day) }), day);
			markSunday(label.createSpan({ cls: "reps-gw-num", text: String(fromISODate(day).getDate()) }), day);
			label.addEventListener("click", () => {
				this.anchor = day;
				this.setMode("day");
			});

			const list = cell.createDiv("reps-gw-list");
			for (const ref of sortTasks(byDay.get(day) ?? [])) this.renderBar(list, ref, { check: true, time: true });
		}
		this.makeDaySelect(body, body);
	}

	private renderMiniMonth(parent: HTMLElement, weekDays: string[], tasks: TaskRef[], today: string): void {
		const busy = new Set(tasks.filter((ref) => !isDone(ref)).map(placeDate));
		const head = parent.createDiv("reps-mini-head");
		head.createSpan({
			cls: "reps-mini-title",
			text: fromISODate(this.anchor).toLocaleDateString(undefined, { month: "long", year: "numeric" }),
		});

		const cells = monthGrid(this.anchor, this.plugin.settings.weekStart);
		const names = parent.createDiv("reps-mini-row reps-mini-names");
		for (const day of cells.slice(0, 7)) markSunday(names.createSpan({ text: weekdayLetter(day) }), day);

		for (let i = 0; i < cells.length; i += 7) {
			const week = cells.slice(i, i + 7);
			const row = parent.createDiv("reps-mini-row");
			for (const day of week) {
				const button = row.createSpan({ cls: "reps-mini-day", text: String(fromISODate(day).getDate()) });
				markSunday(button, day);
				button.toggleClass("is-shown", weekDays.includes(day));
				button.toggleClass("is-other", !sameMonth(day, this.anchor));
				button.toggleClass("is-today", day === today);
				button.toggleClass("has-tasks", busy.has(day));
				button.addEventListener("click", () => this.goTo(day));
			}
		}
	}

	// ----------------------------------------------------------------- month

	private renderMonth(root: HTMLElement, days: string[], tasks: TaskRef[], today: string): void {
		const byDay = groupByDay(tasks);
		const body = root.createDiv("reps-body reps-month");

		const names = body.createDiv("reps-month-names");
		for (const day of days.slice(0, 7)) markSunday(names.createDiv({ text: weekday(day) }), day);

		const grid = body.createDiv("reps-month-grid");
		const lists = new Map<HTMLElement, TaskRef[]>();
		for (const day of days) {
			const cell = grid.createDiv("reps-cell");
			cell.setAttr("data-day", day);
			cell.toggleClass("is-other", !sameMonth(day, this.anchor));
			cell.toggleClass("is-today", day === today);
			markSunday(cell.createDiv({ cls: "reps-cell-date", text: String(fromISODate(day).getDate()) }), day);
			this.makeDayDropTarget(cell, day, false);

			const items = byDay.get(day);
			if (items) lists.set(cell.createDiv("reps-cell-list"), sortTasks(items));

			cell.addEventListener("click", () => {
				this.anchor = day;
				this.setMode("day");
			});
		}
		this.fillMonth(lists);
		this.makeDaySelect(grid, body);
	}

	/** Shows as many tasks as fit, so that the whole month fits the pane. Expects empty lists. */
	private fillMonth(lists: Map<HTMLElement, TaskRef[]>): void {
		const [first] = lists;
		if (!first) return;
		const [list, [sample]] = first;
		const cell = list.parentElement as HTMLElement;
		const room =
			cell.getBoundingClientRect().bottom - list.getBoundingClientRect().top - parseFloat(getComputedStyle(cell).paddingBottom) - 1;
		// A narrow pane has a row of dots instead, and a hidden one has no size yet.
		const dots = getComputedStyle(list).flexDirection === "row";
		let fits = (count: number) => Math.min(count, MONTH_CELL_LIMIT);
		if (!dots && room > 0) {
			this.renderBar(list, sample, {});
			const more = list.createDiv({ cls: "reps-more", text: "+1" });
			const bar = (list.firstElementChild as HTMLElement).offsetHeight;
			const moreHeight = more.offsetHeight;
			const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
			list.empty();
			fits = (count) => barsThatFit(count, room, bar, moreHeight, gap);
		}

		for (const [el, items] of lists) {
			const shown = fits(items.length);
			for (const ref of items.slice(0, shown)) this.renderBar(el, ref, {});
			if (items.length > shown) el.createDiv({ cls: "reps-more", text: `+${items.length - shown}` });
		}
	}

	// ------------------------------------------------------------------ year

	/** Twelve small months. The more tasks a day has, the stronger its tint. */
	private renderYear(root: HTMLElement, days: string[], tasks: TaskRef[], today: string): void {
		const byDay = groupByDay(tasks);
		const body = root.createDiv("reps-body reps-year");
		const grid = body.createDiv("reps-year-grid");

		for (const first of days.filter((day) => day.endsWith("-01"))) {
			const card = grid.createDiv("reps-year-month");
			card.toggleClass("is-current", sameMonth(first, today));
			const sheet = card.createDiv("reps-year-sheet");
			sheet.createDiv({ cls: "reps-year-name", text: romanMonth(first), attr: { "aria-label": monthName(first) } });

			const cells = monthGrid(first, this.plugin.settings.weekStart);
			for (const day of cells.slice(0, 7)) {
				markSunday(sheet.createDiv({ cls: "reps-year-weekday", text: weekdayLetter(day) }), day);
			}
			for (const day of cells) {
				if (!sameMonth(day, first)) {
					sheet.createDiv();
					continue;
				}
				const cell = sheet.createDiv({ cls: "reps-year-day", text: String(fromISODate(day).getDate()) });
				cell.setAttr("data-day", day);
				markSunday(cell, day);
				cell.toggleClass("is-today", day === today);
				const count = byDay.get(day)?.length ?? 0;
				tintDay(cell, count);
				if (count) cell.setAttr("aria-label", `${dayLabel(day)}: ${taskCount(count)}`);
			}

			card.addEventListener("click", (event) => {
				// Clicking beside picked days only lets go of them.
				if (this.selectedDays.size) return;
				const day = cellDay(event.target);
				this.anchor = day ?? first;
				this.setMode(day ? "day" : "month");
			});
		}
		this.makeDaySelect(grid, body);
	}

	/**
	 * This year and the next four on one line. Slide along it to a month, click a
	 * year to open it, or twice to write its goals. With two fingers it stretches,
	 * and then a click opens a month.
	 */
	private renderFiveYears(root: HTMLElement, days: string[], today: string): void {
		const months = days.filter((day) => day.endsWith("-01"));
		const body = root.createDiv("reps-body reps-years");
		const line = body.createDiv("reps-years-line");
		const mark = (day: string, cls: string) => {
			const el = line.createDiv(cls);
			const month = months.indexOf(`${day.slice(0, 8)}01`);
			el.style.top = `${((month + Number(day.slice(8)) / 32) / months.length) * 100}%`;
			return el;
		};

		months.forEach((month, i) => {
			const tick = line.createDiv("reps-years-tick");
			tick.style.top = `${(i / months.length) * 100}%`;
			tick.createSpan({ text: fromISODate(month).toLocaleDateString(undefined, { month: "short" }) });
		});

		const tasks = this.plugin.store.all();
		const goals = new Map<string, string[]>();
		for (const [i, first] of months.filter((day) => day.endsWith("-01-01")).entries()) {
			const year = line.createDiv("reps-years-year");
			year.style.top = `${i * 20}%`;
			year.toggleClass("is-current", first.slice(0, 4) === today.slice(0, 4));
			year.createSpan({ text: yearName(first) });
			for (const { task } of goalsOf(tasks, first.slice(0, 4))) {
				// A goal without a deadline in the year has until its last day.
				const due = task.due ?? task.scheduled ?? "";
				const day = due.startsWith(first.slice(0, 4)) ? due : `${first.slice(0, 4)}-12-31`;
				const text = displayText(task.text);
				const goal = mark(day, "reps-years-mark reps-years-goal");
				goal.setAttr("aria-label", text);
				goal.createSpan({ text });
				goal.toggleClass("is-done", isDone({ task }));
				const month = `${day.slice(0, 8)}01`;
				goals.set(month, [...(goals.get(month) ?? []), text]);
			}
		}
		const now = mark(today, "reps-years-mark reps-years-today");
		now.createSpan({ text: "Today" });
		line.style.setProperty("--reps-today", now.style.top);

		line.addEventListener("click", (event) => {
			const { top, height } = line.getBoundingClientRect();
			const month = months[monthOnLine(event.clientY - top, height, months.length)];
			if (this.lineZoom === 1) {
				this.onYearTap(`${month.slice(0, 4)}-01-01`);
				return;
			}
			this.anchor = month;
			this.setMode("month");
		});
		this.makeMonthSlide(line, months, goals);
		this.makeLineZoom(body, line);
	}

	/** One tap opens the year, once it's clear that no second one follows. Two open its goals. */
	private onYearTap(first: string): void {
		const twice = this.tappedYear === first;
		this.forgetYearTap();
		if (twice) {
			this.editGoals(first.slice(0, 4));
			return;
		}
		this.tappedYear = first;
		this.yearTapTimer = window.setTimeout(() => {
			this.anchor = first;
			this.setMode("year");
		}, DOUBLE_TAP_MS);
	}

	private forgetYearTap(): void {
		window.clearTimeout(this.yearTapTimer);
		this.tappedYear = undefined;
	}

	/** Slide along the five years to a month, and let go to open it. */
	private makeMonthSlide(line: HTMLElement, months: string[], goals: Map<string, string[]>): void {
		const years = Array.from(line.querySelectorAll<HTMLElement>(".reps-years-year"));
		const titles = Array.from(this.contentEl.querySelectorAll<HTMLElement>(".reps-title span"));
		const range = titles.map((title) => title.textContent ?? "");
		const dot = line.createDiv("reps-years-dot");
		const label = line.createDiv("reps-years-label");
		const name = label.createDiv("reps-years-month");
		const note = label.createDiv("reps-years-note");
		let pressedAt = 0;
		let picked: number | undefined;
		let leaving = false;
		onDragSelect(line, {
			slides: true,
			// Zoomed in, one finger scrolls.
			accepts: () => this.lineZoom === 1 && !this.selecting,
			start: (press) => {
				this.selecting = true;
				this.forgetYearTap();
				this.ticker.unlock();
				pressedAt = press.clientX;
				picked = undefined;
				line.addClass("is-choosing");
			},
			move: (event) => {
				const { top, left, height } = line.getBoundingClientRect();
				const y = event.clientY - top;
				const month = monthOnLine(y, height, months.length, picked);
				if (month !== picked) {
					this.ticker.tick();
					picked = month;
					for (const el of [dot, label]) el.style.top = `${((month + 0.5) / months.length) * 100}%`;
					years.forEach((year, i) => year.toggleClass("is-picked", i === Math.floor(month / 12)));
					name.setText(monthName(months[month]));
					note.setText(goals.get(months[month])?.join(", ") ?? "");
				}
				// A finger beside the line would cover the name.
				const covered = event.pointerType === "touch" && event.clientX - left > label.offsetLeft;
				label.toggleClass("is-above", covered && y > 110);
				label.toggleClass("is-below", covered && y <= 110);
				leaving = Math.abs(event.clientX - pressedAt) > CANCEL_PX;
				line.toggleClass("is-leaving", leaving);
				titles.forEach((title, i) =>
					title.setText(leaving ? range[i] : `${monthName(months[month])} ${yearName(months[month])}`),
				);
			},
			end: (cancelled) => {
				this.selecting = false;
				line.removeClass("is-choosing", "is-leaving");
				for (const year of years) year.removeClass("is-picked");
				titles.forEach((title, i) => title.setText(range[i]));
				if (cancelled || leaving || picked === undefined) return;
				this.anchor = months[picked];
				this.setMode("month");
			},
		});
		// On a phone the first slide is silent if nothing was tapped before it.
		line.addEventListener("touchend", () => this.ticker.unlock());
	}

	/** Two fingers stretch the line around the point between them, and the months come out of it. */
	private makeLineZoom(body: HTMLElement, line: HTMLElement): void {
		const { win } = line;
		const ticks = Array.from(line.querySelectorAll<HTMLElement>(".reps-years-tick"));
		let from = 1;
		/** The point of the line that's held, from 0 at its top to 1, and where it is on the screen. */
		let held = 0;
		let at = 0;
		let frame = 0;
		const show = (zoom: number) => {
			this.lineZoom = zoom;
			line.style.setProperty("--reps-zoom", String(zoom));
			line.style.setProperty("--reps-near", String(namesOut(zoom)));
			body.toggleClass("is-zoomed", zoom > 1);
		};
		const hold = (zoom: number) => {
			show(zoom);
			const { top, height } = line.getBoundingClientRect();
			body.scrollTop += top + held * height - at;
		};
		show(this.lineZoom);

		onPinch(body, {
			start: (y) => {
				win.cancelAnimationFrame(frame);
				this.selecting = true;
				this.forgetYearTap();
				const { top, height } = line.getBoundingClientRect();
				from = this.lineZoom;
				at = y;
				held = clamp((y - top) / height, 0, 1);
				ticks.forEach((tick, i) => {
					const away = Math.abs(i + 0.5 - held * ticks.length) / WAVE_MONTHS;
					tick.style.setProperty("--reps-away", String(Math.min(1, away)));
				});
			},
			move: (scale, y) => {
				at = y;
				hold(pulledZoom(from * scale));
			},
			end: () => {
				const start = this.lineZoom;
				const rest = restingZoom(start);
				const still = start === rest || win.matchMedia("(prefers-reduced-motion: reduce)").matches;
				const began = win.performance.now();
				const step = () => {
					const t = still ? 1 : Math.min(1, (win.performance.now() - began) / SETTLE_MS);
					hold(t === 1 ? rest : start + (rest - start) * (1 - (1 - t) ** 3));
					if (t < 1) frame = win.requestAnimationFrame(step);
					else this.selecting = false;
				};
				step();
			},
		});
	}

	// ---------------------------------------------------------- picking days

	/**
	 * Picks days for one task: drag through them, or hold Ctrl/Cmd to pick
	 * several and let go to write it. While any are picked, a plain click or tap
	 * adds and removes days too.
	 */
	private makeDaySelect(grid: HTMLElement, scroller?: HTMLElement): void {
		const cells = Array.from(grid.querySelectorAll<HTMLElement>(DAY_CELLS));
		let before: string[] = [];
		let first = "";
		let adding = false;
		let picking = false;
		onDragSelect(grid, {
			scroller,
			accepts: (press) =>
				cellDay(press.target) !== null && !(press.target as HTMLElement).closest(".reps-bar, button"),
			start: (press) => {
				this.selecting = true;
				this.releasedInDrag = false;
				before = Array.from(this.selectedDays);
				first = cellDay(press.target) ?? "";
				const touch = press.pointerType === "touch";
				const ctrl = press.ctrlKey || press.metaKey;
				adding = ctrl || (touch && before.length > 0);
				if (ctrl) this.writeOnRelease();
				// A mouse that slips a little inside one day is still a click.
				picking = touch;
			},
			move: (event) => {
				const day = dayOf(nearest(cells, event));
				if (day !== first) picking = true;
				if (picking) this.selectDays([...(adding ? before : []), ...dateSpan(first, day)]);
			},
			end: (cancelled) => {
				this.selecting = false;
				if (!picking) return false;
				if (cancelled) this.selectDays(before);
				// Cancelling the box after a plain drag drops the days with it.
				else if (!adding && this.selectedDays.size > 1) this.writeOnSelectedDays(true);
				// Ctrl was let go before the mouse button.
				else if (adding && this.releasedInDrag) this.writeOnSelectedDays();
				return true;
			},
		});

		// Runs before the click handlers of the days and the tasks in them.
		grid.addEventListener(
			"click",
			(event) => {
				const day = cellDay(event.target);
				if (!day || (event.target as HTMLElement).closest("button")) return;
				if (!event.ctrlKey && !event.metaKey && !this.selectedDays.size) return;
				event.stopPropagation();
				if (event.ctrlKey || event.metaKey) this.writeOnRelease();
				const days = new Set(this.selectedDays);
				if (!days.delete(day)) days.add(day);
				this.selectDays(days);
			},
			true,
		);
	}

	/** Opens the task box for the picked days once Ctrl/Cmd is let go. */
	private writeOnRelease(): void {
		if (this.stopWaiting) return;
		const win = this.contentEl.win;
		const onKeyUp = (event: KeyboardEvent) => {
			if (event.key !== "Control" && event.key !== "Meta") return;
			this.stopWaiting?.();
			if (this.selecting) this.releasedInDrag = true;
			else if (this.selectedDays.size) this.writeOnSelectedDays();
		};
		// Ctrl was meant for a shortcut.
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Control" && event.key !== "Meta") this.stopWaiting?.();
		};
		// In another window the release can't be seen; the bar is still there.
		const stop = () => {
			win.removeEventListener("keyup", onKeyUp, true);
			win.removeEventListener("keydown", onKeyDown, true);
			win.removeEventListener("blur", stop);
			this.stopWaiting = undefined;
		};
		win.addEventListener("keyup", onKeyUp, true);
		win.addEventListener("keydown", onKeyDown, true);
		win.addEventListener("blur", stop);
		this.stopWaiting = stop;
	}

	private selectDays(days: Iterable<string>): void {
		this.selectedDays = new Set(Array.from(days).sort());
		this.showSelection();
	}

	/** Marks the picked days and shows what can be done with them. */
	private showSelection(): void {
		const root = this.contentEl;
		for (const cell of Array.from(root.querySelectorAll<HTMLElement>(DAY_CELLS))) {
			cell.toggleClass("is-selected", this.selectedDays.has(dayOf(cell)));
		}

		root.querySelector(".reps-select-bar")?.remove();
		if (!this.selectedDays.size) return;
		const bar = root.createDiv("reps-select-bar");
		bar.createSpan({ cls: "reps-select-label", text: daysLabel(Array.from(this.selectedDays)) });
		bar
			.createEl("button", { cls: "reps-select-add", text: "Add task" })
			.addEventListener("click", () => this.writeOnSelectedDays());
		iconButton(bar, "x", "Clear selection", () => this.selectDays([]));
	}

	/** Days picked one by one stay picked if the box is cancelled, unless `dropOnCancel`. */
	private writeOnSelectedDays(dropOnCancel = false): void {
		this.stopWaiting?.();
		this.plugin.openQuickAdd("", { dates: Array.from(this.selectedDays) }, (added) => {
			if (added || dropOnCancel) this.selectDays([]);
		});
	}

	// ------------------------------------------------------------------ bars

	private renderBar(
		parent: HTMLElement,
		ref: TaskRef,
		options: { check?: boolean; time?: boolean; date?: boolean; plan?: boolean },
	): void {
		const { task } = ref;
		const done = isDone(ref);
		const bar = parent.createDiv({ cls: `reps-bar reps-prio-${task.priority ?? "none"}` });
		bar.toggleClass("is-done", done);

		if (options.check) this.addCheck(bar, ref);
		if (goalYear(ref.path)) {
			bar.addClass("is-goal");
			setIcon(bar.createSpan("reps-bar-goal"), "flag");
		}
		if (options.time && task.startTime) bar.createSpan({ cls: "reps-bar-time", text: task.startTime });
		bar.createSpan({ cls: "reps-bar-text", text: displayText(task.text) });
		const today = todayISO();
		const { scheduled, due } = task;
		if (options.date && scheduled) bar.createSpan({ cls: "reps-bar-date", text: shortDate(scheduled, today) });
		addDue(bar, ref);
		if (options.plan && !scheduled && due !== today) bar.createSpan({ cls: "reps-bar-date", text: "Not planned" });

		bar.addEventListener("click", (event) => {
			event.stopPropagation();
			this.editTask(ref);
		});
		bar.addEventListener("contextmenu", (event) => this.showTaskMenu(event, ref));
		this.makeDraggable(bar, ref);
	}

	private addCheck(parent: HTMLElement, ref: TaskRef): void {
		const done = isDone(ref);
		const check = parent.createDiv({
			cls: "reps-check",
			attr: { role: "checkbox", "aria-checked": String(done), "aria-label": done ? "Reopen" : "Complete" },
		});
		if (done) setIcon(check, "check");
		// Pressing it on a block must not start a drag.
		check.addEventListener("pointerdown", (event) => event.stopPropagation());
		check.addEventListener("click", (event) => {
			event.stopPropagation();
			parent.toggleClass("is-done", !done);
			void this.toggle(ref);
		});
	}

	// ----------------------------------------------------------- drag & drop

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

	private draggedTask(event: DragEvent): TaskRef | undefined {
		const id = this.draggedId ?? event.dataTransfer?.getData("text/plain");
		return this.plugin.store.all().find((r) => r.id === id);
	}

	/** Drop target for whole days; `clearTime` makes dropped tasks all-day. */
	private makeDayDropTarget(el: HTMLElement, day: string, clearTime: boolean): void {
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
			const ref = this.draggedTask(event);
			if (ref) void this.moveToDay(ref, day, clearTime);
		});
	}

	/** Drop target for a time-grid column: the drop position sets the start time. */
	private makeTimeDropTarget(col: HTMLElement, day: string): void {
		if (Platform.isMobile) return;
		col.addEventListener("dragover", (event) => {
			if (!this.draggedId) return;
			event.preventDefault();
			col.addClass("is-drop-target");
		});
		col.addEventListener("dragleave", (event) => {
			if (!col.contains(event.relatedTarget as Node | null)) col.removeClass("is-drop-target");
		});
		col.addEventListener("drop", (event) => {
			event.preventDefault();
			col.removeClass("is-drop-target");
			const ref = this.draggedTask(event);
			if (!ref) return;
			const top = col.getBoundingClientRect().top;
			const start = clamp(snap(pxToMinutes(event.clientY - top), SLOT_SNAP), 0, DAY_MINUTES - SLOT_SNAP);
			const end = Math.min(start + this.plugin.settings.defaultDuration, DAY_MINUTES - 1);
			void this.write(ref, (line) => {
				const timed = setTime(line, fromMinutes(start), fromMinutes(end));
				return placeDate(ref) === day ? timed : setDateField(timed, "scheduled", day);
			});
		});
	}

	// --------------------------------------------------------------- actions

	private showTaskMenu(event: MouseEvent, ref: TaskRef): void {
		event.preventDefault();
		event.stopPropagation();
		const today = todayISO();
		const menu = new Menu();
		menu.addItem((item) => item.setTitle("Edit").setIcon("pencil").onClick(() => this.editTask(ref)));
		menu.addItem((item) =>
			item
				.setTitle(isDone(ref) ? "Reopen" : "Complete")
				.setIcon("check")
				.onClick(() => this.toggle(ref)),
		);
		menu.addSeparator();
		menu.addItem((item) => item.setTitle("Today").setIcon("sun").onClick(() => this.moveToDay(ref, today, false)));
		menu.addItem((item) =>
			item.setTitle("Tomorrow").setIcon("sunrise").onClick(() => this.moveToDay(ref, addDays(today, 1), false)),
		);
		menu.addItem((item) =>
			item
				.setTitle("Next week")
				.setIcon("calendar-plus")
				.onClick(() => this.moveToDay(ref, addDays(today, 7), false)),
		);
		if (ref.task.startTime) {
			menu.addItem((item) =>
				item
					.setTitle("Make all-day")
					.setIcon("calendar")
					.onClick(() => this.write(ref, (line) => setTime(line, null))),
			);
		}
		if (ref.task.scheduled) {
			menu.addItem((item) =>
				item
					.setTitle(ref.task.due ? "Remove planned day" : "Remove date")
					.setIcon("calendar-x")
					.onClick(() => this.write(ref, (line) => setTime(setDateField(line, "scheduled", null), null))),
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
		if (!isDone(ref)) {
			menu.addItem((item) =>
				item
					.setTitle("Start focus")
					.setIcon("timer")
					.onClick(() => this.plugin.startFocusOn({ text: ref.task.text, id: ref.id })),
			);
		}
		menu.addItem((item) => item.setTitle("Open note").setIcon("file-text").onClick(() => this.openTask(ref)));
		menu.showAtMouseEvent(event);
	}

	/** Plans a task for a day. Its deadline, if it has one, stays where it is. */
	private async moveToDay(ref: TaskRef, day: string, clearTime: boolean): Promise<void> {
		if (placeDate(ref) === day && !(clearTime && ref.task.startTime)) return;
		await this.write(ref, (line) => {
			const moved = setDateField(line, "scheduled", day);
			return clearTime ? setTime(moved, null) : moved;
		});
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

	private editTask(ref: TaskRef): void {
		new EditTaskModal(this.app, ref.task, {
			save: (edit) => {
				const text = edit.text === ref.task.text ? edit.text : withTaskTag(edit.text, this.plugin.settings.taskTag);
				return this.plugin.store.updateLine(ref, (line) => applyEdit(line, { ...edit, text }));
			},
			remove: () => this.attempt(() => this.plugin.store.removeLine(ref)),
			openNote: () => void this.openTask(ref),
		}).open();
	}

	private write(ref: TaskRef, transform: (line: string) => string): Promise<void> {
		return this.attempt(() => this.plugin.store.updateLine(ref, transform));
	}

	private async attempt(change: () => Promise<void>): Promise<void> {
		try {
			await change();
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

// ------------------------------------------------------------------ helpers

function iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLElement {
	const button = parent.createEl("button", { cls: "clickable-icon reps-icon-btn", attr: { "aria-label": label } });
	setIcon(button, icon);
	button.addEventListener("click", (event) => {
		event.stopPropagation();
		onClick();
	});
	return button;
}

function isDone(ref: Pick<TaskRef, "task">): boolean {
	return ref.task.status === "x" || ref.task.status === "X";
}

function placeDate(ref: TaskRef): string | undefined {
	return ref.task.scheduled ?? ref.task.due;
}

/** Says how long there is until a close deadline. Where there's no room for the words it's a dot. */
function addDue(parent: HTMLElement, { task }: TaskRef): void {
	const today = todayISO();
	const level = urgency(task, today);
	if (level && task.due) parent.createSpan({ cls: `reps-due is-${level}`, text: dueLabel(task.due, today) });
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

/** Done last, then timed tasks by time, then close deadlines, then by priority and name. */
function sortTasks(refs: TaskRef[]): TaskRef[] {
	const today = todayISO();
	return [...refs].sort(
		(a, b) =>
			Number(isDone(a)) - Number(isDone(b)) ||
			(a.task.startTime ?? "99").localeCompare(b.task.startTime ?? "99") ||
			byDeadline(a.task, b.task, today) ||
			PRIORITY_RANK[a.task.priority ?? "none"] - PRIORITY_RANK[b.task.priority ?? "none"] ||
			a.task.text.localeCompare(b.task.text),
	);
}

function taskCount(count: number): string {
	return `${count} ${count === 1 ? "task" : "tasks"}`;
}

/** Tints a day by how many tasks it has. */
function tintDay(cell: HTMLElement, count: number): void {
	if (!count) return;
	cell.addClass("has-tasks");
	cell.style.setProperty("--reps-load", String(Math.min(count, YEAR_FULL_DAY) / YEAR_FULL_DAY));
}

function markSunday(el: HTMLElement, day: string): void {
	el.toggleClass("reps-sunday", fromISODate(day).getDay() === 0);
}

function romanMonth(iso: string): string {
	return ROMAN_MONTHS[fromISODate(iso).getMonth()];
}

function monthName(iso: string): string {
	return fromISODate(iso).toLocaleDateString(undefined, { month: "long" });
}

function yearName(iso: string): string {
	return fromISODate(iso).toLocaleDateString(undefined, { year: "numeric" });
}

function minutesToPx(minutes: number): number {
	return (minutes / 60) * HOUR_HEIGHT;
}

function pxToMinutes(px: number): number {
	return (px / HOUR_HEIGHT) * 60;
}

function minutesAt(col: HTMLElement, event: MouseEvent): number {
	return pxToMinutes(event.clientY - col.getBoundingClientRect().top);
}

/** The whole-day cell an event landed in, if any. */
function cellDay(target: EventTarget | null): string | null {
	return (target as HTMLElement | null)?.closest?.(DAY_CELLS)?.getAttribute("data-day") ?? null;
}

function dayOf(el: HTMLElement): string {
	return el.getAttr("data-day") ?? "";
}

/** The element under the pointer, or the closest one when it's beside them all. */
function nearest(els: HTMLElement[], { clientX: x, clientY: y }: MouseEvent): HTMLElement {
	const distance = (el: HTMLElement) => {
		const { left, right, top, bottom } = el.getBoundingClientRect();
		return Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
	};
	return els.reduce((best, el) => (distance(el) < distance(best) ? el : best));
}

/** Whether there's more to see in the direction of a wheel movement. */
function canScroll(el: Element, deltaY: number): boolean {
	if (!deltaY) return false;
	// The heights are rounded and scrollTop isn't, so at the very end up to 2 px can seem left.
	return deltaY < 0 ? el.scrollTop > 1 : el.scrollHeight - el.clientHeight - el.scrollTop > 2;
}

function positionBlock(block: HTMLElement, start: number, end: number): void {
	block.style.top = `${minutesToPx(start)}px`;
	block.style.height = `${Math.max(minutesToPx(end - start) - 2, 18)}px`;
}

function rangeLabel(start: number, end: number): string {
	return `${fromMinutes(start)}–${fromMinutes(end)}`;
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

function weekday(iso: string): string {
	return fromISODate(iso).toLocaleDateString(undefined, { weekday: "short" });
}

function weekdayLetter(iso: string): string {
	return fromISODate(iso).toLocaleDateString(undefined, { weekday: "narrow" });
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
