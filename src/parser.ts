import * as chrono from "chrono-node";
import { tagsIn } from "./text";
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
	/** The text gave a time but no day to do it ("at 10"), so the day is the next such time. */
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
	/** The day was chosen on purpose, so a task with only a deadline is planned on it too. */
	picked?: boolean;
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
// Spans the date parser must not read from: tags, wikilinks, markdown links, URLs.
const PROTECTED_RE = /#[^\s#]+|\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g;

// Three-letter day names collide with real words ("read sun tzu", "SAT exam"),
// so they only count as dates after one of these words.
const SHORT_WEEKDAY_RE = /^(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)\.?$/i;
const SHORT_WEEKDAY_LEAD_RE = /\b(on|by|due|next|this|until|till|before)\s+$/i;

// "every monday" isn't one day. The words stay in the text.
const EVERY_LEAD_RE = /\b(?:every|each)(?:\s+other)?\s+$/i;
const DUE_LEAD_RE = /\b(?:due|by|deadline)(?:\s+on)?\s*$/i;
const ON_LEAD_RE = /\bon\s*$/i;
const TIME_LEAD_RE = /\b(?:at|from)\s*$/i;
// chrono makes one date of "due friday tomorrow" and drops the Friday.
const TWO_DAYS_RE = /\b((?:due|by|deadline)\s+(?:on\s+)?\w+day)\s(?=(?:today|tomorrow)\b)/gi;
/** What can stand between a deadline and the day to do it: "due friday, on monday". */
const NEXT_TO_RE = /^\s*(?:,|and)?\s*(?:on)?\s*$/i;

// chrono skips bare hour ranges, so "today 10-12" is read here, but only
// right after a date: on its own "chapters 1-3" is not a time.
const HOUR_RANGE_RE = /^\s+(?:at\s+|from\s+)?(\d{1,2})(?::([0-5]\d))?\s*[-–]\s*(\d{1,2})(?::([0-5]\d))?(?=\s|$)/i;
// chrono reads "18h" as "in 18 hours"; people mean 18:00.
const HOUR_SUFFIX_RE = /^(\d{1,2})h$/i;
// "tomorrow 18h": chrono reads the date and leaves the hour behind.
const HOUR_AFTER_DATE_RE = /^\s+(?:at\s+)?(\d{1,2})h(?=\s|$)/i;

const DAY_END = "23:59";

export function parseTask(input: string, now: Date = new Date()): ParsedTask {
	let text = input.replace(CHECKBOX_RE, "");

	let priority: Priority | undefined;
	text = text.replace(PRIORITY_RE, (_match, lead: string, word: string) => {
		priority ??= PRIORITY_ALIASES[word.toLowerCase()];
		return lead;
	});

	const { plan, deadline } = pickDates(text, now);
	// The one further back goes first, so that the other one stays where it was found.
	for (const date of [plan, deadline].filter((d) => d !== undefined).sort((a, b) => b.index - a.index)) {
		text = cutDate(text, date, date === deadline);
	}
	if (plan ?? deadline) text = text.replace(/\s+,/g, ",").replace(/[\s,]+$/, "");

	let description = text.replace(/\s+/g, " ").trim();
	if (plan && deadline?.startTime) description = withDueTime(description, deadline.startTime);
	const date = plan ?? deadline;
	const tags = tagsIn(description);

	return {
		description,
		priority,
		scheduled: plan?.value,
		due: deadline?.value,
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

/** The day to do it, and the deadline that comes after "due", "by" or "deadline". */
function pickDates(text: string, now: Date): { plan?: FoundDate; deadline?: FoundDate } {
	const [first, ...rest] = findDates(text, now);
	if (!first) return {};
	const isDue = (date: FoundDate) => DUE_LEAD_RE.test(textBefore(text, date));
	// A second time without a day is part of the text.
	const others = rest.filter((date) => !date.dayGuessed);
	if (!isDue(first)) return { plan: first, deadline: others.find(isDue) };

	// "report due friday about the monday meeting" only has a deadline.
	const end = first.index + first.text.length;
	const plan = others.find((date) => !isDue(date) && NEXT_TO_RE.test(text.slice(end, date.index)));
	return { plan, deadline: first };
}

/** The text in front of a date, without an "at" that belongs to its time. */
function textBefore(text: string, date: FoundDate): string {
	const before = text.slice(0, date.index);
	return date.startTime ? before.replace(TIME_LEAD_RE, "") : before;
}

function cutDate(text: string, date: FoundDate, isDeadline: boolean): string {
	const before = textBefore(text, date).replace(isDeadline ? DUE_LEAD_RE : ON_LEAD_RE, "");
	return `${before} ${text.slice(date.index + date.text.length)}`;
}

/** The time in front of a task is when you do it, so the hour of a deadline stays in the text. */
function withDueTime(description: string, time: string): string {
	return `${description} by ${time}`.trim();
}

/** Every date in the text, in order. */
function findDates(text: string, now: Date): FoundDate[] {
	const found: FoundDate[] = [];
	const protectedSpans = Array.from(text.matchAll(PROTECTED_RE), (m) => [
		m.index ?? 0,
		(m.index ?? 0) + m[0].length,
	]);

	// Same length, so the positions still fit the text.
	const apart = text.replace(TWO_DAYS_RE, "$1;");
	for (const result of chrono.casual.parse(apart, now, { forwardDate: true })) {
		const start = result.index;
		const end = start + result.text.length;
		// Already read as the hours of the date before it.
		const last = found[found.length - 1];
		if (last && start < last.index + last.text.length) continue;
		if (protectedSpans.some(([s, e]) => start < e && end > s)) continue;

		const hourWord = HOUR_SUFFIX_RE.exec(result.text.trim());
		if (hourWord) {
			const hour = Number(hourWord[1]);
			if (hour > 23) continue;
			found.push({ index: start, text: result.text, value: toISODate(now), startTime: `${pad(hour)}:00`, dayGuessed: true });
			continue;
		}

		if (EVERY_LEAD_RE.test(text.slice(0, start))) continue;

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
			const to = range && (toClock(range[3], range[4]) ?? (/^24(?::00)?$/.test(`${range[3]}:${range[4] ?? "00"}`) ? DAY_END : undefined));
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
		if (startTime && endTime && endTime <= startTime) {
			// "22-1" runs past midnight, and a task ends with its day.
			endTime = startTime >= "12:00" && endTime < "12:00" ? DAY_END : undefined;
		}

		found.push({
			index: start,
			text: matched,
			value: toISODate(result.start.date()),
			startTime,
			endTime,
			dayGuessed: dayKnown ? undefined : true,
		});
	}
	return found;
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
	return tagsIn(description).some((each) => each.toLowerCase() === tag.toLowerCase());
}

/** Fills in the date (and slot time) from `defaults` when the text gave no day to do it. */
export function applyDefaults(task: ParsedTask, defaults: TaskDefaults = {}): ParsedTask {
	if (!defaults.date || namesDay(task)) return task;
	if (namesDeadline(task)) {
		// The day the box opens with is only a suggestion. A deadline is a better place than that.
		return defaults.picked || defaults.startTime ? onDay(task, defaults.date, defaults) : task;
	}
	const guess = task.scheduled ?? task.due;
	// "at 10" on today's date after 10:00 was read as tomorrow; keep that.
	if (guess && guess > defaults.date) return task;
	return onDay(task, defaults.date, defaults);
}

/** The tasks to add: one for each selected day, unless the text names its own day. */
export function tasksToAdd(task: ParsedTask, defaults: TaskDefaults = {}): ParsedTask[] {
	if (namesDay(task) || !defaults.dates?.length) return [applyDefaults(task, defaults)];
	return defaults.dates.map((date) => onDay(task, date, defaults));
}

/** The text says which day to do it. */
function namesDay(task: ParsedTask): boolean {
	return Boolean(task.scheduled) && !task.dayGuessed;
}

/** The text says when it's due, but not when to do it. */
function namesDeadline(task: ParsedTask): boolean {
	return Boolean(task.due) && !task.scheduled && !task.dayGuessed;
}

function onDay(task: ParsedTask, date: string, slot: TaskDefaults): ParsedTask {
	if (namesDeadline(task)) {
		return {
			...task,
			description: task.startTime ? withDueTime(task.description, task.startTime) : task.description,
			scheduled: date,
			startTime: slot.startTime,
			endTime: slot.endTime,
		};
	}
	// "due at 10" is a deadline on the day itself.
	const dueThatDay = Boolean(task.due) && !task.scheduled;
	return {
		...task,
		scheduled: dueThatDay ? undefined : date,
		due: dueThatDay ? date : task.due,
		startTime: task.startTime ?? slot.startTime,
		endTime: task.startTime ? task.endTime : slot.endTime,
		dayGuessed: undefined,
	};
}

/** Replaces the deadline in quick add text, e.g. with "in 3 days", or (with null) removes it. */
export function setDeadlineWords(text: string, words: string | null, now: Date = new Date()): string {
	const { deadline } = pickDates(text, now);
	const rest = (deadline ? cutDate(text, deadline, true) : text).replace(/\s+/g, " ").trim();
	return words === null ? rest : `${rest} due ${words}`.trim();
}

/** Replaces any !priority word in quick add text with the given one. */
export function setPriorityToken(text: string, priority: Priority | null): string {
	const stripped = text.replace(PRIORITY_RE, "$1").replace(/\s+/g, " ").trim();
	return priority ? `${stripped} !${priority}`.trim() : stripped;
}
