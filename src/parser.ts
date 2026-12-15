import * as chrono from "chrono-node";

export type Priority = "highest" | "high" | "medium" | "low" | "lowest";

export interface ParsedTask {
	/** Task text with priority and date words removed. Tags stay in place. */
	description: string;
	priority?: Priority;
	/** YYYY-MM-DD */
	scheduled?: string;
	/** YYYY-MM-DD */
	due?: string;
	tags: string[];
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

	return { description, priority, scheduled, due, tags };
}

export function formatTask(task: ParsedTask, options: FormatOptions = {}): string {
	let description = task.description;
	const taskTag = options.taskTag?.trim();
	if (taskTag && !hasTag(description, taskTag)) {
		description = `${taskTag} ${description}`;
	}

	const parts = [`- [ ] ${description}`];
	if (task.priority) parts.push(PRIORITY_EMOJI[task.priority]);
	if (options.created) parts.push(`➕ ${options.created}`);
	if (task.scheduled) parts.push(`⏳ ${task.scheduled}`);
	if (task.due) parts.push(`📅 ${task.due}`);
	return parts.join(" ");
}

export function toISODate(date: Date): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

interface FoundDate {
	index: number;
	text: string;
	value: string;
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

		// "March" or "next month" alone gives no real day to put on a task.
		if (!result.start.isCertain("day") && !result.start.isCertain("weekday")) continue;

		if (
			SHORT_WEEKDAY_RE.test(result.text.trim()) &&
			!SHORT_WEEKDAY_LEAD_RE.test(text.slice(0, start))
		) {
			continue;
		}

		return { index: start, text: result.text, value: toISODate(result.start.date()) };
	}
	return undefined;
}

function hasTag(description: string, tag: string): boolean {
	return Array.from(description.matchAll(TAG_RE), (m) => m[2].toLowerCase()).includes(
		tag.toLowerCase(),
	);
}
