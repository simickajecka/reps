import { addDays, toISODate } from "../dates";
import type { FocusMode } from "./session";

// One line per finished session, in a plain note:
// - 2026-12-15 09:00 - 09:25 🍅 25m read GRPO paper #learn
// 🍅 marks a pomo, ⏱ the stopwatch. The minutes are time spent focused,
// which is less than end minus start when the session was paused.

export interface FocusRecord {
	date: string;
	start: string;
	end: string;
	minutes: number;
	mode: FocusMode;
	text: string;
}

/** Shorter sessions that were stopped early aren't logged. */
export const MIN_LOGGED_MINUTES = 5;

const RECORD_RE = /^\s*[-*+]\s+(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\s+(🍅|⏱️?)\s*(\d+)m\b\s*(.*)$/u;
const TAG_RE = /(^|\s)(#[^\s#]+)/g;

function clock(date: Date): string {
	return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function makeRecord(mode: FocusMode, startedAt: number, endedAt: number, focusedMs: number, text = ""): FocusRecord {
	const start = new Date(startedAt);
	return {
		date: toISODate(start),
		start: clock(start),
		end: clock(new Date(endedAt)),
		minutes: Math.round(focusedMs / 60_000),
		mode,
		text: text.trim(),
	};
}

export function formatRecord(record: FocusRecord): string {
	const marker = record.mode === "pomo" ? "🍅" : "⏱";
	const text = record.text ? ` ${record.text}` : "";
	return `- ${record.date} ${record.start} - ${record.end} ${marker} ${record.minutes}m${text}`;
}

export function parseRecords(content: string): FocusRecord[] {
	const records: FocusRecord[] = [];
	for (const line of content.split(/\r?\n/)) {
		const m = RECORD_RE.exec(line);
		if (!m) continue;
		records.push({
			date: m[1],
			start: m[2].padStart(5, "0"),
			end: m[3].padStart(5, "0"),
			mode: m[4] === "🍅" ? "pomo" : "stopwatch",
			minutes: Number(m[5]),
			text: m[6].trim(),
		});
	}
	return records;
}

export function recordTags(record: FocusRecord): string[] {
	return Array.from(record.text.matchAll(TAG_RE), (m) => m[2].toLowerCase());
}

export interface FocusSummary {
	todayMinutes: number;
	todayPomos: number;
	weekMinutes: number;
	totalMinutes: number;
	/** Minutes per tag over the last 7 days, largest first. "" collects untagged time. */
	byTag: [string, number][];
	/** Minutes for each of the last 7 days, oldest first. */
	byDay: [string, number][];
	today: FocusRecord[];
}

export function summarize(records: FocusRecord[], today: string): FocusSummary {
	const weekFrom = addDays(today, -6);
	const byDay = new Map<string, number>();
	for (let i = 6; i >= 0; i--) byDay.set(addDays(today, -i), 0);
	const byTag = new Map<string, number>();
	const summary: FocusSummary = {
		todayMinutes: 0,
		todayPomos: 0,
		weekMinutes: 0,
		totalMinutes: 0,
		byTag: [],
		byDay: [],
		today: [],
	};

	for (const record of records) {
		summary.totalMinutes += record.minutes;
		if (record.date === today) {
			summary.todayMinutes += record.minutes;
			if (record.mode === "pomo") summary.todayPomos += 1;
			summary.today.push(record);
		}
		if (record.date >= weekFrom && record.date <= today) {
			summary.weekMinutes += record.minutes;
			byDay.set(record.date, (byDay.get(record.date) ?? 0) + record.minutes);
			const tags = recordTags(record);
			for (const tag of tags.length ? tags : [""]) byTag.set(tag, (byTag.get(tag) ?? 0) + record.minutes);
		}
	}

	summary.byDay = Array.from(byDay);
	summary.byTag = Array.from(byTag).sort((a, b) => b[1] - a[1]);
	summary.today.sort((a, b) => a.start.localeCompare(b.start));
	return summary;
}

/** "1h 25m", "40m". */
export function formatMinutes(minutes: number): string {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	if (!h) return `${m}m`;
	return m ? `${h}h ${m}m` : `${h}h`;
}
