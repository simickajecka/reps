import { describe, expect, it } from "vitest";
import { formatMinutes, formatRecord, makeRecord, parseRecords, summarize } from "../src/focus/log";
import {
	type FocusLengths,
	elapsedMs,
	endsAt,
	formatClock,
	isFinished,
	isWaiting,
	nextPhase,
	pauseSession,
	remainingMs,
	restoreSession,
	resumeSession,
	startSession,
	withLengths,
} from "../src/focus/session";

const MIN = 60_000;
const lengths: FocusLengths = { focus: 25, short: 5, long: 15, longEvery: 4 };
const t0 = new Date(2026, 11, 15, 9, 0).getTime();

describe("focus session", () => {
	it("counts down from the focus length", () => {
		const s = startSession("pomo", lengths, t0, { text: "read GRPO paper #learn" });
		expect(remainingMs(s, t0 + 10 * MIN)).toBe(15 * MIN);
		expect(endsAt(s)).toBe(t0 + 25 * MIN);
		expect(isFinished(s, t0 + 24 * MIN)).toBe(false);
		expect(isFinished(s, t0 + 25 * MIN)).toBe(true);
	});

	it("stops the clock while paused", () => {
		let s = startSession("pomo", lengths, t0);
		s = pauseSession(s, t0 + 10 * MIN);
		expect(endsAt(s)).toBeUndefined();
		expect(remainingMs(s, t0 + 60 * MIN)).toBe(15 * MIN);
		s = resumeSession(s, t0 + 60 * MIN);
		expect(endsAt(s)).toBe(t0 + 75 * MIN);
		expect(elapsedMs(s, t0 + 65 * MIN)).toBe(15 * MIN);
	});

	it("knows a phase ended while the app was asleep", () => {
		const s = startSession("pomo", lengths, t0);
		expect(isFinished(s, t0 + 3 * 60 * MIN)).toBe(true);
		expect(endsAt(s)).toBe(t0 + 25 * MIN);
	});

	it("never finishes a stopwatch", () => {
		const s = startSession("stopwatch", lengths, t0);
		expect(endsAt(s)).toBeUndefined();
		expect(isFinished(s, t0 + 600 * MIN)).toBe(false);
		expect(elapsedMs(s, t0 + 90 * MIN)).toBe(90 * MIN);
	});

	it("takes a long break after every fourth focus", () => {
		let s = startSession("pomo", lengths, t0, { text: "x" });
		const phases: string[] = [];
		for (let i = 0; i < 8; i++) {
			s = nextPhase(s, lengths);
			phases.push(s.phase);
		}
		expect(phases).toEqual(["short", "focus", "short", "focus", "short", "focus", "long", "focus"]);
		expect(s.task).toEqual({ text: "x" });
	});

	it("waits to be started after a phase change", () => {
		const next = nextPhase(startSession("pomo", lengths, t0), lengths);
		expect(isWaiting(next)).toBe(true);
		expect(next.length).toBe(5 * MIN);
		const started = resumeSession(next, t0 + 30 * MIN);
		expect(isWaiting(started)).toBe(false);
		expect(started.startedAt).toBe(t0 + 30 * MIN);
	});

	it("applies new lengths only to a phase that hasn't started", () => {
		const longer: FocusLengths = { focus: 50, short: 10, long: 25, longEvery: 3 };
		const running = startSession("pomo", lengths, t0);
		expect(withLengths(running, longer).length).toBe(25 * MIN);
		const waiting = nextPhase(running, lengths);
		expect(withLengths(waiting, longer).length).toBe(10 * MIN);
	});

	it("restores saved sessions and drops damaged ones", () => {
		const s = pauseSession(startSession("pomo", lengths, t0, { text: "a", id: "Inbox.md:3" }), t0 + MIN);
		expect(restoreSession(JSON.parse(JSON.stringify(s)))).toEqual(s);
		expect(restoreSession({ mode: "pomo" })).toBeUndefined();
		expect(restoreSession(null)).toBeUndefined();
	});

	it("formats the clock", () => {
		expect(formatClock(25 * MIN)).toBe("25:00");
		expect(formatClock(59_400)).toBe("00:59");
		expect(formatClock(62 * MIN + 3000)).toBe("1:02:03");
	});
});

describe("focus log", () => {
	it("writes and reads records", () => {
		const record = makeRecord("pomo", t0, t0 + 25 * MIN, 25 * MIN, "read GRPO paper #learn");
		const line = formatRecord(record);
		expect(line).toBe("- 2026-12-15 09:00 - 09:25 🍅 25m read GRPO paper #learn");
		expect(parseRecords(`# Focus\n\n${line}\n`)).toEqual([record]);
	});

	it("logs focused minutes, not wall time, after a pause", () => {
		const record = makeRecord("stopwatch", t0, t0 + 50 * MIN, 40 * MIN);
		expect(formatRecord(record)).toBe("- 2026-12-15 09:00 - 09:50 ⏱ 40m");
	});

	it("reads hand-written lines and skips other text", () => {
		const content = [
			"Some notes about focus",
			"- 2026-12-14 7:30 - 8:00 ⏱️ 30m",
			"* 2026-12-14 10:00 - 10:25 🍅 25m stats #study",
			"- [ ] 2026-12-14 not a record",
		].join("\r\n");
		const records = parseRecords(content);
		expect(records).toHaveLength(2);
		expect(records[0]).toMatchObject({ start: "07:30", mode: "stopwatch", minutes: 30, text: "" });
		expect(records[1]).toMatchObject({ mode: "pomo", text: "stats #study" });
	});

	it("sums today, the week and time per tag", () => {
		const content = [
			"- 2026-12-15 09:00 - 09:25 🍅 25m read GRPO paper #learn",
			"- 2026-12-15 11:00 - 11:25 🍅 25m exam #study",
			"- 2026-12-14 20:00 - 21:00 ⏱ 60m #learn",
			"- 2026-12-12 10:00 - 10:30 ⏱ 30m email",
			"- 2026-12-01 10:00 - 10:30 ⏱ 30m old",
		].join("\n");
		const s = summarize(parseRecords(content), "2026-12-15");
		expect(s.todayMinutes).toBe(50);
		expect(s.todayPomos).toBe(2);
		expect(s.weekMinutes).toBe(140);
		expect(s.totalMinutes).toBe(170);
		expect(s.byTag).toEqual([
			["#learn", 85],
			["", 30],
			["#study", 25],
		]);
		expect(s.byDay).toHaveLength(7);
		expect(s.byDay[6]).toEqual(["2026-12-15", 50]);
		expect(s.byDay[3]).toEqual(["2026-12-12", 30]);
	});

	it("formats minutes", () => {
		expect(formatMinutes(40)).toBe("40m");
		expect(formatMinutes(60)).toBe("1h");
		expect(formatMinutes(85)).toBe("1h 25m");
	});
});
