import { Events, Notice, Platform } from "obsidian";
import type RepsPlugin from "../main";
import { MIN_LOGGED_MINUTES, formatRecord, makeRecord } from "./log";
import {
	type FocusLengths,
	type FocusMode,
	type FocusSession,
	type FocusTask,
	elapsedMs,
	endsAt,
	isFinished,
	isRunning,
	isWaiting,
	nextPhase,
	pauseSession,
	remainingMs,
	restoreSession,
	resumeSession,
	startSession,
	withLengths,
} from "./session";

/**
 * Owns the one focus session. Events: "tick" every second while a session
 * exists, "changed" when it starts, pauses, moves to another phase or ends.
 */
export class FocusController extends Events {
	session?: FocusSession;
	private audio?: AudioContext;
	private completing = false;

	constructor(private readonly plugin: RepsPlugin) {
		super();
	}

	lengths(): FocusLengths {
		const s = this.plugin.settings;
		return { focus: s.focusMinutes, short: s.shortBreakMinutes, long: s.longBreakMinutes, longEvery: s.longBreakEvery };
	}

	/** Takes the session saved before a reload, and finishes it if it ended meanwhile. */
	restore(saved: unknown): void {
		this.session = restoreSession(saved);
		void this.tick();
	}

	async start(mode: FocusMode = "pomo", task?: FocusTask): Promise<void> {
		if (this.session) await this.logEarly(this.session);
		this.unlockAudio();
		this.session = startSession(mode, this.lengths(), Date.now(), task ?? this.session?.task);
		this.handOff();
		await this.changed();
	}

	async pause(): Promise<void> {
		if (!this.session || !isRunning(this.session)) return;
		this.session = pauseSession(this.session, Date.now());
		await this.changed();
	}

	async resume(): Promise<void> {
		if (!this.session || isRunning(this.session)) return;
		this.unlockAudio();
		this.session = resumeSession(this.session, Date.now());
		this.handOff();
		await this.changed();
	}

	/** Starts, pauses or resumes, whichever fits. */
	async toggle(): Promise<void> {
		if (!this.session) await this.start();
		else if (isRunning(this.session)) await this.pause();
		else await this.resume();
	}

	/** Ends the session. Focus time worth keeping is logged. */
	async stop(): Promise<void> {
		if (!this.session) return;
		const logged = await this.logEarly(this.session);
		const focused = this.session.phase === "focus" && !isWaiting(this.session);
		this.session = undefined;
		if (focused && !logged) new Notice(`Not logged: sessions under ${MIN_LOGGED_MINUTES} minutes are skipped.`);
		await this.changed();
	}

	/** Moves on to the next phase now: ends focus early, or skips a break. */
	async skip(): Promise<void> {
		if (!this.session || this.session.mode !== "pomo") return;
		await this.logEarly(this.session);
		this.session = nextPhase(this.session, this.lengths());
		await this.changed();
	}

	/** Call after the lengths in settings change. */
	async lengthsChanged(): Promise<void> {
		if (this.session) this.session = withLengths(this.session, this.lengths());
		await this.changed();
	}

	async setTask(task?: FocusTask): Promise<void> {
		if (this.session) {
			this.session = { ...this.session, task };
			await this.changed();
		}
	}

	/** Called every second. Finishes a pomo phase whose time is up. */
	async tick(): Promise<void> {
		const session = this.session;
		if (!session) return;
		const now = Date.now();
		// The log can't be read or written until Obsidian has loaded the vault.
		const ready = this.plugin.app.workspace.layoutReady;
		if (!isFinished(session, now) || this.completing || !ready) {
			this.trigger("tick");
			return;
		}

		this.completing = true;
		try {
			const end = endsAt(session) ?? now;
			if (session.phase === "focus") {
				await this.log(session, end, session.length);
			}
			this.session = nextPhase(session, this.lengths());
			const late = now - end > 60_000;
			if (session.phase === "focus") {
				const kind = this.session.phase === "long" ? "a long" : "a short";
				this.notify("Focus done", late ? `Finished while Obsidian was closed. Time for ${kind} break.` : `Time for ${kind} break.`);
			} else {
				this.notify("Break over", "Ready for the next focus?");
			}
			await this.changed();
		} finally {
			this.completing = false;
		}
	}

	/** Logs a focus phase that ends before its time, if it ran long enough. */
	private async logEarly(session: FocusSession): Promise<boolean> {
		if (session.phase !== "focus" || isWaiting(session)) return false;
		const now = Date.now();
		const focused = elapsedMs(session, now);
		if (focused < MIN_LOGGED_MINUTES * 60_000) return false;
		await this.log(session, now, focused);
		return true;
	}

	private async log(session: FocusSession, end: number, focused: number): Promise<void> {
		if (session.startedAt === undefined) return;
		const record = makeRecord(session.mode, session.startedAt, end, focused, session.task?.text);
		try {
			await this.plugin.appendFocusRecord(formatRecord(record));
		} catch (error) {
			new Notice(`Couldn't log the session: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	private async changed(): Promise<void> {
		this.trigger("changed");
		await this.plugin.saveSettings();
	}

	private notify(title: string, body: string): void {
		new Notice(`${title}. ${body}`, 8000);
		this.chime();
		if (Platform.isDesktopApp && typeof Notification !== "undefined") {
			try {
				new Notification(title, { body, silent: this.plugin.settings.focusSound });
			} catch {
				// The in-app notice is enough.
			}
		}
	}

	/** Browsers only allow sound after a click, so the audio is set up when the user starts a timer. */
	private unlockAudio(): void {
		if (!this.plugin.settings.focusSound) return;
		try {
			this.audio ??= new AudioContext();
			void this.audio.resume();
		} catch {
			this.audio = undefined;
		}
	}

	private chime(): void {
		const ctx = this.audio;
		if (!ctx || !this.plugin.settings.focusSound) return;
		const t = ctx.currentTime;
		[784, 988, 1175].forEach((frequency, i) => {
			const at = t + i * 0.18;
			const osc = ctx.createOscillator();
			const gain = ctx.createGain();
			osc.type = "sine";
			osc.frequency.value = frequency;
			gain.gain.setValueAtTime(0.0001, at);
			gain.gain.exponentialRampToValueAtTime(0.2, at + 0.02);
			gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
			osc.connect(gain).connect(ctx.destination);
			osc.start(at);
			osc.stop(at + 0.65);
		});
	}

	/**
	 * iOS suspends Obsidian in the background, so nothing here can ring.
	 * Running a Shortcut lets the system Clock app keep time instead.
	 */
	private handOff(): void {
		const name = this.plugin.settings.focusShortcut;
		const session = this.session;
		if (!name || !session || session.mode !== "pomo" || !Platform.isIosApp) return;
		const minutes = Math.max(1, Math.ceil(remainingMs(session, Date.now()) / 60_000));
		window.open(
			`shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${minutes}`,
		);
	}
}
