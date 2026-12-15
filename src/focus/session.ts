// The focus timer as plain data. Times are wall-clock milliseconds, so a
// session stays correct when the app sleeps, reloads or is killed: nothing
// depends on a ticking interval.

export type FocusMode = "pomo" | "stopwatch";
export type Phase = "focus" | "short" | "long";

export interface FocusLengths {
	/** Minutes. */
	focus: number;
	short: number;
	long: number;
	/** A long break after this many focus sessions in a row. */
	longEvery: number;
}

export interface FocusTask {
	text: string;
	/** `path:line` of the task, when it came from one. */
	id?: string;
}

export interface FocusSession {
	mode: FocusMode;
	phase: Phase;
	task?: FocusTask;
	/** When this phase first started; undefined while it waits to be started. */
	startedAt?: number;
	/** Run time before the last resume. */
	elapsed: number;
	/** When the timer last started running; undefined while paused or waiting. */
	resumedAt?: number;
	/** Planned length of a pomo phase. Unused by the stopwatch. */
	length: number;
	/** Focus phases finished in a row, for long breaks. */
	streak: number;
}

const MINUTE = 60_000;

export function phaseLength(phase: Phase, lengths: FocusLengths): number {
	return Math.max(1, lengths[phase]) * MINUTE;
}

/** A new session, running from `now`. */
export function startSession(mode: FocusMode, lengths: FocusLengths, now: number, task?: FocusTask): FocusSession {
	return {
		mode,
		phase: "focus",
		task,
		startedAt: now,
		elapsed: 0,
		resumedAt: now,
		length: phaseLength("focus", lengths),
		streak: 0,
	};
}

export function isRunning(session: FocusSession): boolean {
	return session.resumedAt !== undefined;
}

/** Waiting for the user to start the phase: a break after focus, or focus after a break. */
export function isWaiting(session: FocusSession): boolean {
	return session.startedAt === undefined;
}

export function elapsedMs(session: FocusSession, now: number): number {
	return session.elapsed + (session.resumedAt !== undefined ? Math.max(0, now - session.resumedAt) : 0);
}

export function remainingMs(session: FocusSession, now: number): number {
	return Math.max(0, session.length - elapsedMs(session, now));
}

/** When a running pomo phase reaches its length; undefined for the stopwatch or while paused. */
export function endsAt(session: FocusSession): number | undefined {
	if (session.mode !== "pomo" || session.resumedAt === undefined) return undefined;
	return session.resumedAt + (session.length - session.elapsed);
}

export function isFinished(session: FocusSession, now: number): boolean {
	const end = endsAt(session);
	return end !== undefined && now >= end;
}

export function pauseSession(session: FocusSession, now: number): FocusSession {
	if (session.resumedAt === undefined) return session;
	return { ...session, elapsed: elapsedMs(session, now), resumedAt: undefined };
}

export function resumeSession(session: FocusSession, now: number): FocusSession {
	if (session.resumedAt !== undefined) return session;
	return { ...session, startedAt: session.startedAt ?? now, resumedAt: now };
}

/** The phase after this one: a break after focus (long every few), focus after a break. */
export function nextPhase(session: FocusSession, lengths: FocusLengths): FocusSession {
	const streak = session.phase === "focus" ? session.streak + 1 : session.streak;
	let phase: Phase = "focus";
	if (session.phase === "focus") phase = streak % Math.max(1, lengths.longEvery) === 0 ? "long" : "short";
	return {
		mode: session.mode,
		phase,
		task: session.task,
		startedAt: undefined,
		elapsed: 0,
		resumedAt: undefined,
		length: phaseLength(phase, lengths),
		streak: phase === "long" ? 0 : streak,
	};
}

/**
 * Applies new lengths to a phase that hasn't started yet. A running or paused
 * phase keeps the length it started with; the new lengths apply from the next one.
 */
export function withLengths(session: FocusSession, lengths: FocusLengths): FocusSession {
	if (!isWaiting(session) || session.mode !== "pomo") return session;
	return { ...session, length: phaseLength(session.phase, lengths) };
}

/** Accepts a session read back from saved plugin data, or drops it if it's damaged. */
export function restoreSession(value: unknown): FocusSession | undefined {
	if (!value || typeof value !== "object") return undefined;
	const s = value as Partial<FocusSession>;
	const modeOk = s.mode === "pomo" || s.mode === "stopwatch";
	const phaseOk = s.phase === "focus" || s.phase === "short" || s.phase === "long";
	if (!modeOk || !phaseOk || typeof s.elapsed !== "number" || typeof s.length !== "number") return undefined;
	return {
		mode: s.mode as FocusMode,
		phase: s.phase as Phase,
		task: s.task && typeof s.task.text === "string" ? { text: s.task.text, id: s.task.id } : undefined,
		startedAt: typeof s.startedAt === "number" ? s.startedAt : undefined,
		elapsed: s.elapsed,
		resumedAt: typeof s.resumedAt === "number" ? s.resumedAt : undefined,
		length: s.length,
		streak: typeof s.streak === "number" ? s.streak : 0,
	};
}

/** "24:59", or "1:02:03" past an hour. */
export function formatClock(ms: number): string {
	const total = Math.round(ms / 1000);
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	const mm = String(m).padStart(2, "0");
	const ss = String(s).padStart(2, "0");
	return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
