import { addDays, fromISODate, startOfWeek, type WeekStart } from "../dates";

// How often a habit is due, and what counts as done. Dates are "YYYY-MM-DD".

export type Repeat =
	| { kind: "daily" }
	/** Weekdays, 0 = Sunday. */
	| { kind: "days"; days: number[] }
	/** Any days, this many times a week. */
	| { kind: "weekly"; times: number }
	| { kind: "interval"; every: number };

export interface Checkin {
	date: string;
	/** ✅: done in full, whatever the amount. */
	done: boolean;
	amount?: number;
	note?: string;
}

export interface HabitRules {
	repeat: Repeat;
	/** Amount that completes a day; 1 for habits that are just done or not. */
	goal: number;
	/** First day of an "every N days" cycle. */
	anchor?: string;
}

const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAILY: Repeat = { kind: "daily" };
const WEEKLY_RE = /^(\d+)\s*(?:x|times?)?\s*(?:a|per|each|\/)?\s*weeks?$/;
const INTERVAL_RE = /^every\s+(\d+)\s+days?$/;

/** Reads the `repeat` property: "every day", "mon, wed, fri", "3 per week", "every 2 days". */
export function parseRepeat(value: unknown): Repeat {
	const text = (Array.isArray(value) ? value.join(", ") : typeof value === "string" ? value : "").trim().toLowerCase();
	if (!text || /^(every\s*day|daily|each day)$/.test(text)) return DAILY;
	if (text === "weekdays") return { kind: "days", days: [1, 2, 3, 4, 5] };
	if (text === "weekends") return { kind: "days", days: [0, 6] };
	if (text === "every other day") return { kind: "interval", every: 2 };

	const interval = INTERVAL_RE.exec(text);
	if (interval) {
		const every = Number(interval[1]);
		return every > 1 ? { kind: "interval", every } : DAILY;
	}

	const weekly = WEEKLY_RE.exec(text);
	if (weekly) {
		const times = Math.max(1, Number(weekly[1]));
		return times >= 7 ? DAILY : { kind: "weekly", times };
	}

	const tokens = text.split(/[\s,;&]+/).filter((t) => t && t !== "and");
	const days = tokens.map((t) => DAY_NAMES.indexOf(t.slice(0, 3)));
	if (days.length && days.every((d) => d >= 0)) {
		const unique = Array.from(new Set(days)).sort((a, b) => a - b);
		return unique.length === 7 ? DAILY : { kind: "days", days: unique };
	}
	return DAILY;
}

/** The `repeat` value Reps writes. */
export function formatRepeat(repeat: Repeat): string {
	switch (repeat.kind) {
		case "daily":
			return "every day";
		case "days":
			return repeat.days.map((d) => DAY_NAMES[d]).join(", ");
		case "weekly":
			return `${repeat.times} per week`;
		case "interval":
			return `every ${repeat.every} days`;
	}
}

/** For display: "Every day", "Mon, Wed, Fri", "3 times a week", "Every 2 days". */
export function describeRepeat(repeat: Repeat): string {
	switch (repeat.kind) {
		case "daily":
			return "Every day";
		case "days":
			if (repeat.days.join() === "1,2,3,4,5") return "Weekdays";
			if (repeat.days.join() === "0,6") return "Weekends";
			return repeat.days.map((d) => DAY_NAMES[d][0].toUpperCase() + DAY_NAMES[d].slice(1)).join(", ");
		case "weekly":
			return repeat.times === 1 ? "Once a week" : `${repeat.times} times a week`;
		case "interval":
			return `Every ${repeat.every} days`;
	}
}

export function daysBetween(from: string, to: string): number {
	return Math.round((fromISODate(to).getTime() - fromISODate(from).getTime()) / 86_400_000);
}

export function checkinValue(checkin: Checkin | undefined, goal: number): number {
	if (!checkin) return 0;
	return checkin.done ? Math.max(goal, checkin.amount ?? 0) : (checkin.amount ?? 0);
}

export function isComplete(checkin: Checkin | undefined, goal: number): boolean {
	return checkinValue(checkin, goal) >= goal;
}

/** Due on this date? Weekly habits can be done on any day, so they're always due. */
export function isDue(rules: HabitRules, date: string): boolean {
	const { repeat } = rules;
	switch (repeat.kind) {
		case "daily":
		case "weekly":
			return true;
		case "days":
			return repeat.days.includes(fromISODate(date).getDay());
		case "interval": {
			if (!rules.anchor) return true;
			const offset = daysBetween(rules.anchor, date);
			return offset >= 0 && offset % repeat.every === 0;
		}
	}
}

function completeInWeek(rules: HabitRules, checkins: Map<string, Checkin>, weekStart: string, until?: string): number {
	let count = 0;
	for (let i = 0; i < 7; i++) {
		const day = addDays(weekStart, i);
		if (until && day > until) break;
		if (isComplete(checkins.get(day), rules.goal)) count++;
	}
	return count;
}

export interface DayState {
	/** Should show up for this day. */
	due: boolean;
	complete: boolean;
	value: number;
	goal: number;
	/** Weekly habits: days done this week, up to this date. */
	weekDone?: number;
}

export function dayState(rules: HabitRules, checkins: Map<string, Checkin>, date: string, weekStart: WeekStart): DayState {
	const value = checkinValue(checkins.get(date), rules.goal);
	const complete = value >= rules.goal;
	if (rules.repeat.kind !== "weekly") return { due: isDue(rules, date), complete, value, goal: rules.goal };
	const weekDone = completeInWeek(rules, checkins, startOfWeek(date, weekStart), date);
	return { due: complete || weekDone < rules.repeat.times, complete, value, goal: rules.goal, weekDone };
}

export interface Streaks {
	current: number;
	best: number;
	unit: "day" | "week";
}

function firstDate(rules: HabitRules, checkins: Map<string, Checkin>): string | undefined {
	let first = rules.anchor;
	for (const date of checkins.keys()) if (!first || date < first) first = date;
	return first;
}

/**
 * Runs of due days done in a row (weeks, for weekly habits). Today, or the
 * current week, only extends a streak: not being done yet doesn't break it.
 */
export function streaks(rules: HabitRules, checkins: Map<string, Checkin>, today: string, weekStart: WeekStart): Streaks {
	const weekly = rules.repeat.kind === "weekly";
	const result: Streaks = { current: 0, best: 0, unit: weekly ? "week" : "day" };
	const first = firstDate(rules, checkins);
	if (!first || first > today) return result;

	let run = 0;
	if (weekly) {
		const times = (rules.repeat as { times: number }).times;
		const thisWeek = startOfWeek(today, weekStart);
		for (let week = startOfWeek(first, weekStart); week <= thisWeek; week = addDays(week, 7)) {
			if (completeInWeek(rules, checkins, week, today) >= times) run++;
			else if (week !== thisWeek) run = 0;
			result.best = Math.max(result.best, run);
		}
	} else {
		for (let day = first; day <= today; day = addDays(day, 1)) {
			if (!isDue(rules, day)) continue;
			if (isComplete(checkins.get(day), rules.goal)) run++;
			else if (day !== today) run = 0;
			result.best = Math.max(result.best, run);
		}
	}
	result.current = run;
	return result;
}

export interface MonthStats {
	/** Days done in the month. */
	done: number;
	/** Due days done out of due days so far, 0–1; not given for weekly habits. */
	rate?: number;
}

export function monthStats(rules: HabitRules, checkins: Map<string, Checkin>, month: string, today: string): MonthStats {
	const prefix = month.slice(0, 7);
	let done = 0;
	let due = 0;
	let dueDone = 0;
	for (let day = `${prefix}-01`; day.startsWith(prefix) && day <= today; day = addDays(day, 1)) {
		const complete = isComplete(checkins.get(day), rules.goal);
		if (complete) done++;
		// Today counts once it's done; until then it's still open.
		if (isDue(rules, day) && (day < today || complete)) {
			due++;
			if (complete) dueDone++;
		}
	}
	if (rules.repeat.kind === "weekly" || !due) return { done };
	return { done, rate: dueDone / due };
}

export function totalDone(rules: HabitRules, checkins: Map<string, Checkin>): number {
	let total = 0;
	for (const checkin of checkins.values()) if (isComplete(checkin, rules.goal)) total++;
	return total;
}
