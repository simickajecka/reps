import * as chrono from "chrono-node";
import { toISODate } from "./dates";

export { toISODate };

export type Priority = "highest" | "high" | "medium" | "low" | "lowest";

export interface ParsedTask {
	/** Task text with priority and date words removed. Tags stay in place. */
	description: string;
	priority?: Priority;
	/** YYYY-MM-DD */
	scheduled?: string;
	/** YYYY-MM-DD */
	due?: string;
	/** HH:mm, 24-hour */
	startTime?: string;
	/** HH:mm, 24-hour; only with startTime */
	endTime?: string;
	/** The text gave a time but no day ("at 10"), so the day is the next such time. */
	dayGuessed?: boolean;
	tags: string[];
}

/** What a task gets when its text doesn't say, e.g. the day and slot clicked in the planner. */
export interface TaskDefaults {
	date?: string;
	/** Several selected days: the task is added once on each. */
	dates?: string[];
	startTime?: string;
	endTime?: string;
}

export interface FormatOptions {
	/** Tasks plugin global filter, e.g. "#task". Prepended when missing. */
	taskTag?: string;
	/** YYYY-MM-DD; adds a ➕ created date when set. */
	created?: string;
}

export const PRIORITY_EMOJI: Record<Priority, string> = {
	highest: "🔺",
	high: "⏫",
	medium: "🔼",
	low: "🔽",
	lowest: "⏬",
};

const PRIORITY_ALIASES: Record<string, Priority> = {
	highest: "highest",
	high: "high",
	h: "high",
	medium: "medium",
	med: "medium",
	m: "medium",
	low: "low",
	l: "low",
	lowest: "lowest",
};

const PRIORITY_RE = /(^|\s)!(highest|high|medium|med|lowest|low|h|m|l)(?=\s|$)/gi;
const CHECKBOX_RE = /^\s*(?:[-*+]\s+)?\[[ xX]?\]\s*/;
const TAG_RE = /(^|\s)(#[^\s#]+)/g;
// Spans the date parser must not read from: tags, wikilinks, markdown links, URLs.
const PROTECTED_RE = /#[^\s#]+|\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g;

// Three-letter day names collide with real words ("read sun tzu", "SAT exam"),
// so they only count as dates after one of these words.
const SHORT_WEEKDAY_RE = /^(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)\.?$/i;
const SHORT_WEEKDAY_LEAD_RE = /\b(on|by|due|next|this|until|till|before)\s+$/i;

const DUE_LEAD_RE = /\b(?:due|by)(?:\s+on)?\s*$/i;
const ON_LEAD_RE = /\bon\s*$/i;
const TIME_LEAD_RE = /\b(?:at|from)\s*$/i;

// chrono skips bare hour ranges, so "today 10-12" is read here, but only
// right after a date: on its own "chapters 1-3" is not a time.
const HOUR_RANGE_RE = /^\s+(?:at\s+|from\s+)?(\d{1,2})(?::([0-5]\d))?\s*[-–]\s*(\d{1,2})(?::([0-5]\d))?(?=\s|$)/i;
// chrono reads "18h" as "in 18 hours"; people mean 18:00.
const HOUR_SUFFIX_RE = /^(\d{1,2})h$/i;
// "tomorrow 18h": chrono reads the date and leaves the hour behind.
const HOUR_AFTER_DATE_RE = /^\s+(?:at\s+)?(\d{1,2})h(?=\s|$)/i;

export function parseTask(input: string, now: Date = new Date()): ParsedTask {
	let text = input.replace(CHECKBOX_RE, "");

	let priority: Priority | undefined;
	text = text.replace(PRIORITY_RE, (_match, lead: string, word: string) => {
		priority ??= PRIORITY_ALIASES[word.toLowerCase()];
		return lead;
	});

	let scheduled: string | undefined;
	let due: string | undefined;
	const date = findDate(text, now);
	if (date) {
		let before = text.slice(0, date.index);
		const after = text.slice(date.index + date.text.length);
		if (date.startTime) before = before.replace(TIME_LEAD_RE, "");
		if (DUE_LEAD_RE.test(before)) {
			due = date.value;
			before = before.replace(DUE_LEAD_RE, "");
		} else {
			scheduled = date.value;
			before = before.replace(ON_LEAD_RE, "");
		}
		text = `${before} ${after}`;
	}

	const description = text.replace(/\s+/g, " ").trim();
	const tags = Array.from(description.matchAll(TAG_RE), (m) => m[2]);

	return {
		description,
		priority,
		scheduled,
		due,
		startTime: date?.startTime,
		endTime: date?.endTime,
		dayGuessed: date?.dayGuessed,
		tags,
	};
}

export function formatTask(task: ParsedTask, options: FormatOptions = {}): string {
	const description = withTaskTag(task.description, options.taskTag);

	const time = task.startTime ? `${task.startTime}${task.endTime ? ` - ${task.endTime}` : ""} ` : "";
	const parts = [`- [ ] ${time}${description}`];
	if (task.priority) parts.push(PRIORITY_EMOJI[task.priority]);
	if (options.created) parts.push(`➕ ${options.created}`);
	if (task.scheduled) parts.push(`⏳ ${task.scheduled}`);
	if (task.due) parts.push(`📅 ${task.due}`);
	return parts.join(" ");
}

/** Adds the Tasks global filter tag when it's set and missing. */
export function withTaskTag(description: string, taskTag = ""): string {
	const tag = taskTag.trim();
	return tag && !hasTag(description, tag) ? `${tag} ${description}` : description;
}

interface FoundDate {
	index: number;
	text: string;
	value: string;
	startTime?: string;
	endTime?: string;
	dayGuessed?: boolean;
}

function findDate(text: string, now: Date): FoundDate | undefined {
	const protectedSpans = Array.from(text.matchAll(PROTECTED_RE), (m) => [
		m.index ?? 0,
		(m.index ?? 0) + m[0].length,
	]);

	for (const result of chrono.casual.parse(text, now, { forwardDate: true })) {
		const start = result.index;
		const end = start + result.text.length;
		if (protectedSpans.some(([s, e]) => start < e && end > s)) continue;

		const hourWord = HOUR_SUFFIX_RE.exec(result.text.trim());
		if (hourWord) {
			const hour = Number(hourWord[1]);
			if (hour > 23) continue;
			return { index: start, text: result.text, value: toISODate(now), startTime: `${pad(hour)}:00`, dayGuessed: true };
		}

		const dayKnown = result.start.isCertain("day") || result.start.isCertain("weekday");
		const hourKnown = result.start.isCertain("hour");
		// "March" or "next month" alone gives no real day to put on a task.
		// A time alone ("at 10") means the next such time, today or tomorrow.
		if (!dayKnown && !hourKnown) continue;

		if (
			SHORT_WEEKDAY_RE.test(result.text.trim()) &&
			!SHORT_WEEKDAY_LEAD_RE.test(text.slice(0, start))
		) {
			continue;
		}

		let matched = result.text;
		let startTime = hourKnown ? clock(result.start.date()) : undefined;
		let endTime = startTime && result.end?.isCertain("hour") ? clock(result.end.date()) : undefined;
		if (!startTime) {
			const rest = text.slice(end);
			const range = HOUR_RANGE_RE.exec(rest);
			const from = range && toClock(range[1], range[2]);
			const to = range && toClock(range[3], range[4]);
			const hour = HOUR_AFTER_DATE_RE.exec(rest);
			const hourTime = hour && toClock(hour[1], undefined);
			if (range && from && to) {
				startTime = from;
				endTime = to;
				matched = text.slice(start, end + range[0].length);
			} else if (hour && hourTime) {
				startTime = hourTime;
				matched = text.slice(start, end + hour[0].length);
			}
		}
		if (startTime && endTime && endTime <= startTime) endTime = undefined;

		return {
			index: start,
			text: matched,
			value: toISODate(result.start.date()),
			startTime,
			endTime,
			dayGuessed: dayKnown ? undefined : true,
		};
	}
	return undefined;
}

function pad(n: number): string {
	return String(n).padStart(2, "0");
}

function clock(date: Date): string {
	return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toClock(hour: string, minute: string | undefined): string | undefined {
	const h = Number(hour);
	const m = Number(minute ?? 0);
	if (h > 23 || m > 59) return undefined;
	return `${pad(h)}:${pad(m)}`;
}

function hasTag(description: string, tag: string): boolean {
	return Array.from(description.matchAll(TAG_RE), (m) => m[2].toLowerCase()).includes(
		tag.toLowerCase(),
	);
}

/** Fills in the date (and slot time) from `defaults` when the text gave no date. */
export function applyDefaults(task: ParsedTask, defaults: TaskDefaults = {}): ParsedTask {
	const day = task.scheduled ?? task.due;
	if (!defaults.date || (day && !task.dayGuessed)) return task;
	// "at 10" on today's date after 10:00 was read as tomorrow; keep that.
	if (day && day > defaults.date) return task;
	return onDay(task, defaults.date, defaults);
}

/** The tasks to add: one for each selected day, unless the text names its own day. */
export function tasksToAdd(task: ParsedTask, defaults: TaskDefaults = {}): ParsedTask[] {
	const namesDay = Boolean(task.scheduled ?? task.due) && !task.dayGuessed;
	if (namesDay || !defaults.dates?.length) return [applyDefaults(task, defaults)];
	return defaults.dates.map((date) => onDay(task, date, defaults));
}

function onDay(task: ParsedTask, date: string, slot: TaskDefaults): ParsedTask {
	return {
		...task,
		scheduled: task.due ? undefined : date,
		due: task.due ? date : undefined,
		startTime: task.startTime ?? slot.startTime,
		endTime: task.startTime ? task.endTime : slot.endTime,
		dayGuessed: undefined,
	};
}

/** Replaces any !priority word in quick add text with the given one. */
export function setPriorityToken(text: string, priority: Priority | null): string {
	const stripped = text.replace(PRIORITY_RE, "$1").replace(/\s+/g, " ").trim();
	return priority ? `${stripped} !${priority}`.trim() : stripped;
}
