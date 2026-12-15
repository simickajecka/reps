import { type Checkin, type HabitRules, type Repeat, formatRepeat, parseRepeat } from "./schedule";

// A habit is a note. Its properties say how often it's due; its body holds
// one list line per day it was checked in:
//
//   ---
//   repeat: 3 per week
//   goal: 8
//   unit: glasses
//   ---
//   - 2026-12-14 ✅
//   - 2026-12-15 5 felt good
//
// After the date: ✅ for done, a number for an amount, ❌ for a day marked
// missed. Anything after that is a note. A date with only a note is done.

export type Section = "morning" | "afternoon" | "evening" | "anytime";
export const SECTIONS: Section[] = ["morning", "afternoon", "evening", "anytime"];

export interface HabitInfo {
	name: string;
	rules: HabitRules;
	unit?: string;
	section: Section;
	icon?: string;
	archived: boolean;
	checkins: Map<string, Checkin>;
}

const LINE_RE = /^(\s*[-*+]\s+)(\d{4}-\d{2}-\d{2})(?=\s|$)\s*(.*)$/;
const AMOUNT_RE = /^(\d+(?:[.,]\d+)?)(?:\/\d+(?:[.,]\d+)?)?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Index of the first line after the frontmatter. */
function bodyStart(lines: string[]): number {
	if (lines[0]?.trim() !== "---") return 0;
	for (let i = 1; i < lines.length; i++) {
		if (lines[i].trim() === "---" || lines[i].trim() === "...") return i + 1;
	}
	return 0;
}

function parseLine(line: string): Checkin | undefined {
	const m = LINE_RE.exec(line);
	if (!m) return undefined;
	const [first = "", ...rest] = m[3].split(/\s+/).filter(Boolean);
	const note = (text: string) => (text ? { note: text } : {});
	if (first === "✅" || first === "✔️" || first === "✔") return { date: m[2], done: true, ...note(rest.join(" ")) };
	if (first === "❌") return { date: m[2], done: false, amount: 0, ...note(rest.join(" ")) };
	const amount = AMOUNT_RE.exec(first);
	if (amount) return { date: m[2], done: false, amount: Number(amount[1].replace(",", ".")), ...note(rest.join(" ")) };
	return { date: m[2], done: true, ...note(m[3].trim()) };
}

/** Check-ins by date. Several lines for one day add up. */
export function parseCheckins(content: string): Map<string, Checkin> {
	const lines = content.split(/\r?\n/);
	const map = new Map<string, Checkin>();
	for (let i = bodyStart(lines); i < lines.length; i++) {
		const checkin = parseLine(lines[i]);
		if (!checkin) continue;
		const seen = map.get(checkin.date);
		if (!seen) {
			map.set(checkin.date, checkin);
			continue;
		}
		const amount = (seen.amount ?? 0) + (checkin.amount ?? 0);
		map.set(checkin.date, {
			date: checkin.date,
			done: seen.done || checkin.done,
			amount: seen.amount !== undefined || checkin.amount !== undefined ? amount : undefined,
			note: [seen.note, checkin.note].filter(Boolean).join("; ") || undefined,
		});
	}
	return map;
}

function formatAmount(n: number): string {
	return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export function formatCheckin(checkin: Checkin): string {
	let mark = "✅";
	if (!checkin.done) mark = checkin.amount === 0 ? "❌" : formatAmount(checkin.amount ?? 0);
	return `- ${checkin.date} ${mark}${checkin.note ? ` ${checkin.note}` : ""}`;
}

/** Sets one day's check-in line, or removes it with `null`. Other text is left alone. */
export function setCheckin(content: string, date: string, checkin: Checkin | null): string {
	const eol = content.includes("\r\n") ? "\r\n" : "\n";
	const lines = content.split(/\r?\n/);
	const start = bodyStart(lines);
	const line = checkin ? formatCheckin({ ...checkin, date }) : undefined;

	let at = -1;
	let before = -1;
	let last = -1;
	for (let i = lines.length - 1; i >= start; i--) {
		const m = LINE_RE.exec(lines[i]);
		if (!m) continue;
		if (last < 0) last = i;
		if (m[2] === date) {
			if (at >= 0) lines.splice(at, 1);
			at = i;
		} else if (m[2] > date) {
			before = i;
		}
	}

	if (at >= 0) {
		if (line) lines[at] = line;
		else lines.splice(at, 1);
		return lines.join(eol);
	}
	if (!line) return content;
	if (before >= 0) {
		lines.splice(before, 0, line);
		return lines.join(eol);
	}
	if (last >= 0) {
		lines.splice(last + 1, 0, line);
		return lines.join(eol);
	}

	// First check-in: start the list at the end of the note.
	while (lines.length > start && lines[lines.length - 1].trim() === "") lines.pop();
	const previous = lines[lines.length - 1]?.trim() ?? "";
	const needsGap = lines.length > start && !/^[-*+]\s/.test(previous);
	return [...lines, ...(needsGap ? [""] : []), line, ""].join(eol);
}

function text(value: unknown): string | undefined {
	if (typeof value === "string" && value.trim()) return value.trim();
	if (typeof value === "number") return String(value);
	return undefined;
}

/** Reads a habit from its note's name, properties and text. */
export function readHabit(name: string, frontmatter: Record<string, unknown> | undefined, content: string): HabitInfo {
	const fm = frontmatter ?? {};
	const checkins = parseCheckins(content);

	// "goal: 8 glasses" works as well as "goal: 8" with "unit: glasses".
	let goal = 1;
	let unit = text(fm.unit);
	const goalText = text(fm.goal);
	const goalMatch = goalText ? /^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(goalText) : null;
	if (goalMatch) {
		const n = Number(goalMatch[1].replace(",", "."));
		if (n > 0) goal = n;
		unit ??= goalMatch[2] || undefined;
	}

	const sectionText = text(fm.section)?.toLowerCase();
	const section = SECTIONS.find((s) => s === sectionText) ?? "anytime";
	const start = text(fm.start);
	let anchor = start && DATE_RE.test(start) ? start : undefined;
	if (!anchor) for (const date of checkins.keys()) if (!anchor || date < anchor) anchor = date;

	return {
		name,
		rules: { repeat: parseRepeat(fm.repeat), goal, anchor },
		unit,
		section,
		icon: text(fm.icon),
		archived: fm.archived === true || fm.archived === "true",
		checkins,
	};
}

export interface NewHabit {
	repeat: Repeat;
	goal?: number;
	unit?: string;
	section: Section;
	icon?: string;
}

/** The note for a new habit. */
export function habitNote(habit: NewHabit): string {
	const props = [`repeat: ${formatRepeat(habit.repeat)}`];
	if (habit.goal && habit.goal > 1) props.push(`goal: ${habit.goal}`);
	if (habit.unit) props.push(`unit: ${JSON.stringify(habit.unit)}`);
	if (habit.section !== "anytime") props.push(`section: ${habit.section}`);
	if (habit.icon) props.push(`icon: ${JSON.stringify(habit.icon)}`);
	return `---\n${props.join("\n")}\n---\n`;
}
