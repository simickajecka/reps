import type { Priority } from "../parser";
import { tagsIn } from "../text";

// Reads and edits single lines in the Tasks plugin emoji format, e.g.
//   - [ ] read GRPO paper #learn ⏫ ⏳ 2026-12-16 📅 2026-12-20

export type DateField = "scheduled" | "due" | "start" | "done" | "created" | "cancelled";

export interface TaskLine {
	/** Checkbox character: " " open, "x" done, "/" in progress, "-" cancelled, ... */
	status: string;
	/** Description with all task fields removed. Tags stay in. */
	text: string;
	tags: string[];
	priority?: Priority;
	scheduled?: string;
	due?: string;
	start?: string;
	done?: string;
	created?: string;
	cancelled?: string;
	recurrence?: string;
	/** HH:mm from a leading "10:00" or "10:00 - 12:00" (Day Planner format). */
	startTime?: string;
	endTime?: string;
}

// Tasks in quotes and callouts have a > in front.
const TASK_RE = /^([\s>]*(?:[-*+]|\d+[.)])\s+\[)(.)(\]\s?)(.*)$/;

const DATE = "(\\d{4}-\\d{2}-\\d{2})";
const VS = "\\uFE0F?"; // emoji variation selector some editors add

const DATE_MARKERS: Record<DateField, string> = {
	scheduled: "(?:⏳|⌛)",
	due: "(?:📅|📆|🗓)",
	start: "🛫",
	done: "✅",
	created: "➕",
	cancelled: "❌",
};

// What Reps writes for each field.
const DATE_EMOJI: Record<DateField, string> = {
	scheduled: "⏳",
	due: "📅",
	start: "🛫",
	done: "✅",
	created: "➕",
	cancelled: "❌",
};

const PRIORITIES: [string, Priority][] = [
	["🔺", "highest"],
	["⏫", "high"],
	["🔼", "medium"],
	["🔽", "low"],
	["⏬", "lowest"],
];

const FIELD_START = "🔺⏫🔼🔽⏬⏳⌛📅📆🗓🛫✅➕❌🔁🆔⛔🏁";
const RECURRENCE_RE = new RegExp(`🔁${VS}\\s*([^${FIELD_START}^]+?)\\s*(?=[${FIELD_START}^]|$)`, "u");
const OTHER_FIELDS_RE = new RegExp(`(?:🆔|⛔|🏁)${VS}\\s*[^\\s${FIELD_START}]*`, "gu");
const BLOCK_ID_RE = /\s\^[\w-]+\s*$/;
const ALL_FIELDS_RE = new RegExp(
	[
		`(?:${Object.values(DATE_MARKERS).join("|")})${VS}\\s*\\d{4}-\\d{2}-\\d{2}`,
		`(?:${PRIORITIES.map(([emoji]) => emoji).join("|")})${VS}`,
		`🔁${VS}\\s*[^${FIELD_START}^]+?(?=\\s*(?:[${FIELD_START}^]|$))`,
		`(?:🆔|⛔|🏁)${VS}\\s*[^\\s${FIELD_START}]*`,
	].join("|"),
	"gu",
);
const TIME_PREFIX_RE = /^([01]?\d|2[0-3]):([0-5]\d)(?:\s*-\s*(?:([01]?\d|2[0-3]):([0-5]\d)|(24:00)))?(?=\s|$)\s*/;

function fieldRegex(field: DateField, flags = "u"): RegExp {
	return new RegExp(`\\s*${DATE_MARKERS[field]}${VS}\\s*${DATE}`, flags);
}

export function isTaskLine(line: string): boolean {
	return TASK_RE.test(line);
}

export function parseTaskLine(line: string): TaskLine | null {
	const match = TASK_RE.exec(line);
	if (!match) return null;
	const status = match[2];
	let body = match[4];

	const task: TaskLine = { status, text: "", tags: [] };

	for (const field of Object.keys(DATE_MARKERS) as DateField[]) {
		const re = fieldRegex(field);
		const found = re.exec(body);
		if (found) {
			task[field] = found[1];
			body = body.replace(fieldRegex(field, "gu"), "");
		}
	}

	for (const [emoji, priority] of PRIORITIES) {
		if (body.includes(emoji)) {
			task.priority ??= priority;
			body = body.split(new RegExp(`\\s*${emoji}${VS}`, "u")).join("");
		}
	}

	const recurrence = RECURRENCE_RE.exec(body);
	if (recurrence) {
		task.recurrence = recurrence[1].trim();
		body = body.replace(recurrence[0], "");
	}

	body = body.replace(OTHER_FIELDS_RE, "").replace(BLOCK_ID_RE, "");
	body = body.replace(/\s+/g, " ").trim();

	const time = TIME_PREFIX_RE.exec(body);
	if (time) {
		task.startTime = `${time[1].padStart(2, "0")}:${time[2]}`;
		if (time[3]) task.endTime = `${time[3].padStart(2, "0")}:${time[4]}`;
		else if (time[5]) task.endTime = "23:59";
		body = body.slice(time[0].length);
	}
	task.text = body;
	task.tags = tagsIn(task.text);
	return task;
}

/** Sets, replaces or (with null) removes one date field on a task line. */
export function setDateField(line: string, field: DateField, value: string | null): string {
	const replacement = ` ${DATE_EMOJI[field]} ${value}`;
	let replaced = false;
	// Rewrite the first occurrence in place and drop any duplicates.
	const updated = line.replace(fieldRegex(field, "gu"), () => {
		if (value === null || replaced) return "";
		replaced = true;
		return replacement;
	});
	if (replaced || value === null) return updated;

	const blockId = BLOCK_ID_RE.exec(line);
	if (blockId) {
		return line.slice(0, blockId.index).trimEnd() + replacement + blockId[0];
	}
	return line.trimEnd() + replacement;
}

/** Sets or (with null) removes the priority. New priorities go at the end, like dates. */
export function setPriority(line: string, priority: Priority | null): string {
	let updated = line;
	for (const [emoji] of PRIORITIES) {
		updated = updated.split(new RegExp(`\\s*${emoji}${VS}`, "u")).join("");
	}
	const emoji = PRIORITIES.find(([, p]) => p === priority)?.[0];
	if (!emoji) return updated;

	const blockId = BLOCK_ID_RE.exec(updated);
	if (blockId) {
		return updated.slice(0, blockId.index).trimEnd() + ` ${emoji}` + blockId[0];
	}
	return `${updated.trimEnd()} ${emoji}`;
}

/** Replaces the description. The time stays in front and the other fields move behind it, in order. */
export function setText(line: string, text: string): string {
	return line.replace(TASK_RE, (_m, head: string, status: string, close: string, rest: string) => {
		const blockId = BLOCK_ID_RE.exec(rest)?.[0] ?? "";
		const body = rest.slice(0, rest.length - blockId.length);
		const fields = Array.from(body.matchAll(ALL_FIELDS_RE), (m) => m[0].trim());
		const time = TIME_PREFIX_RE.exec(body.replace(ALL_FIELDS_RE, " ").trim())?.[0].trim() ?? "";
		const parts = [time, text.trim(), ...fields, blockId.trim()].filter(Boolean);
		return `${head}${status}${close.trimEnd()} ${parts.join(" ")}`;
	});
}

export interface TaskEdit {
	text: string;
	/** The day it's planned for. */
	scheduled: string | null;
	/** The deadline. */
	due: string | null;
	startTime: string | null;
	endTime: string | null;
	priority: Priority | null;
}

/** Applies an edit, leaving every part that didn't change exactly as it was. */
export function applyEdit(line: string, edit: TaskEdit): string {
	const task = parseTaskLine(line);
	if (!task) return line;
	let next = line;
	if (edit.text !== task.text) next = setText(next, edit.text);
	if (edit.startTime !== (task.startTime ?? null) || edit.endTime !== (task.endTime ?? null)) {
		next = setTime(next, edit.startTime, edit.endTime);
	}
	for (const field of ["scheduled", "due"] as const) {
		if (edit[field] !== (task[field] ?? null)) next = setDateField(next, field, edit[field]);
	}
	if (edit.priority !== (task.priority ?? null)) next = setPriority(next, edit.priority);
	return next;
}

function indent(line: string): number {
	return line.length - line.replace(/^[\s>]+/, "").length;
}

/** The task at `index` with the subtasks and notes under it. */
export function taskBlock(lines: string[], index: number): string[] {
	let end = index + 1;
	for (let i = end; i < lines.length; i++) {
		// A blank line belongs to the task only when more of it follows.
		if (/^[\s>]*$/.test(lines[i])) continue;
		if (indent(lines[i]) <= indent(lines[index])) break;
		end = i + 1;
	}
	return lines.slice(index, end);
}

/** The lines without the task at `index`. Throws if subtasks or notes hang under it. */
export function removeTask(lines: string[], index: number): string[] {
	if (taskBlock(lines, index).length > 1) {
		throw new Error("This task has lines under it. Open its note to delete it.");
	}
	return lines.filter((_line, i) => i !== index);
}

/** Sets or (with null) removes the leading time. */
export function setTime(line: string, start: string | null, end: string | null = null): string {
	return line.replace(TASK_RE, (_m, head: string, status: string, close: string, rest: string) => {
		const text = rest.replace(TIME_PREFIX_RE, "");
		const time = start ? `${start}${end ? ` - ${end}` : ""} ` : "";
		return `${head}${status}${close.trimEnd()} ${time}${text}`;
	});
}

export function setStatus(line: string, status: string): string {
	return line.replace(TASK_RE, (_m, head: string, _s: string, close: string, rest: string) => `${head}${status}${close}${rest}`);
}

/**
 * Checks a task off (adding a ✅ date) or reopens it (removing the ✅ date).
 * Used when the Tasks plugin isn't installed; it can't create the next
 * occurrence of a recurring task.
 */
export function toggleDone(line: string, today: string): string {
	const task = parseTaskLine(line);
	if (!task) return line;
	if (task.status === "x" || task.status === "X") {
		return setDateField(setStatus(line, " "), "done", null);
	}
	return setDateField(setStatus(line, "x"), "done", today);
}
