// Dates are passed around as local "YYYY-MM-DD" strings, the same form the
// Tasks plugin writes. They sort and compare correctly as plain strings.

export type ViewMode = "day" | "3day" | "week" | "month" | "year" | "5year";
/** 0 = Sunday, 1 = Monday, as in Date.getDay(). */
export type WeekStart = 0 | 1;

export function toISODate(date: Date): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

export function fromISODate(iso: string): Date {
	const [y, m, d] = iso.split("-").map(Number);
	return new Date(y, m - 1, d);
}

export function todayISO(): string {
	return toISODate(new Date());
}

export function addDays(iso: string, days: number): string {
	const date = fromISODate(iso);
	date.setDate(date.getDate() + days);
	return toISODate(date);
}

/** Whole days from one date to another; below zero when the second one is earlier. */
export function daysBetween(from: string, to: string): number {
	// Rounded, because a day with a clock change isn't 24 hours.
	return Math.round((fromISODate(to).getTime() - fromISODate(from).getTime()) / 86_400_000);
}

export function startOfWeek(iso: string, weekStart: WeekStart): string {
	const offset = (fromISODate(iso).getDay() - weekStart + 7) % 7;
	return addDays(iso, -offset);
}

export function startOfMonth(iso: string): string {
	return `${iso.slice(0, 7)}-01`;
}

/** January 1st of the date's year, or of a year some years away from it. */
function startOfYear(iso: string, yearsAway = 0): string {
	return toISODate(new Date(fromISODate(iso).getFullYear() + yearsAway, 0, 1));
}

export function sameMonth(a: string, b: string): boolean {
	return a.slice(0, 7) === b.slice(0, 7);
}

/** Every day from one date to the other, both included, in calendar order. */
export function dateSpan(a: string, b: string): string[] {
	const [first, last] = a <= b ? [a, b] : [b, a];
	const days: string[] = [];
	for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
	return days;
}

export function dayLabel(iso: string): string {
	const today = todayISO();
	if (iso === today) return "Today";
	if (iso === addDays(today, 1)) return "Tomorrow";
	return fromISODate(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

/** "24 Dec – 27 Dec (4 days)" for days in a row, otherwise "3 days". Expects sorted days. */
export function daysLabel(days: string[]): string {
	if (days.length === 1) return dayLabel(days[0]);
	const last = days[days.length - 1];
	if (dateSpan(days[0], last).length !== days.length) return `${days.length} days`;
	const short = (iso: string) => fromISODate(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
	return `${short(days[0])} – ${short(last)} (${days.length} days)`;
}

function run(start: string, count: number): string[] {
	return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/** Whole weeks covering the anchor's month: 35 or 42 days, sometimes 28. */
export function monthGrid(anchor: string, weekStart: WeekStart): string[] {
	const first = startOfMonth(anchor);
	const date = fromISODate(first);
	const last = toISODate(new Date(date.getFullYear(), date.getMonth() + 1, 0));
	const start = startOfWeek(first, weekStart);
	const days: string[] = [];
	for (let day = start; day <= last || days.length % 7 !== 0; day = addDays(day, 1)) {
		days.push(day);
	}
	return days;
}

/** What a view shows: the day it's opened on and, for a week moved off its usual start, its first day. */
export interface Place {
	anchor: string;
	weekFrom?: string;
}

/** Moves a view by single days. The anchor stays the same day while that day is still in view. */
export function shiftDays(mode: ViewMode, place: Place, weekStart: WeekStart, by: number): Place {
	if (mode !== "week") return { anchor: addDays(place.anchor, by) };
	const from = addDays(daysInView(mode, place, weekStart)[0], by);
	const to = addDays(from, 6);
	const anchor = place.anchor < from ? from : place.anchor > to ? to : place.anchor;
	return { anchor, weekFrom: from === startOfWeek(from, weekStart) ? undefined : from };
}

export function daysInView(mode: ViewMode, { anchor, weekFrom }: Place, weekStart: WeekStart): string[] {
	switch (mode) {
		case "day":
			return [anchor];
		case "3day":
			return run(anchor, 3);
		case "week":
			return run(weekFrom ?? startOfWeek(anchor, weekStart), 7);
		case "month":
			return monthGrid(anchor, weekStart);
		case "year":
			return dateSpan(startOfYear(anchor), addDays(startOfYear(anchor, 1), -1));
		case "5year":
			return dateSpan(startOfYear(anchor), addDays(startOfYear(anchor, 5), -1));
	}
}

/** The anchor one step back (-1) or forward (+1) in the given view. Five years stay where they are. */
export function stepAnchor(mode: Exclude<ViewMode, "5year">, anchor: string, direction: 1 | -1): string {
	switch (mode) {
		case "day":
			return addDays(anchor, direction);
		case "3day":
			return addDays(anchor, 3 * direction);
		case "week":
			return addDays(anchor, 7 * direction);
		case "month": {
			const date = fromISODate(startOfMonth(anchor));
			return toISODate(new Date(date.getFullYear(), date.getMonth() + direction, 1));
		}
		case "year":
			return startOfYear(anchor, direction);
	}
}
