import { ItemView, Menu, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import { fromISODate, todayISO } from "../dates";
import type RepsPlugin from "../main";
import type { RepsSettings } from "../settings";
import { displayText } from "../text";
import { type FocusRecord, formatMinutes, parseRecords, summarize } from "./log";
import { TaskPickModal, focusCandidates } from "./pick";
import {
	type FocusMode,
	type FocusTask,
	elapsedMs,
	formatClock,
	isRunning,
	isWaiting,
	phaseLength,
} from "./session";

export const FOCUS_VIEW = "reps-focus";

const PHASE_LABEL = { focus: "Focus", short: "Short break", long: "Long break" } as const;
const RING_RADIUS = 100;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const SVG_NS = "http://www.w3.org/2000/svg";
const TAG_LIMIT = 6;
/** Focus and short break minutes offered next to the timer. */
const PRESETS: [number, number][] = [
	[25, 5],
	[45, 15],
	[50, 10],
];
const LONG_BREAKS = [15, 20, 25, 30];
const LONG_EVERY = [2, 3, 4, 5];

export class FocusView extends ItemView {
	private records: FocusRecord[] = [];
	/** Mode and task picked before a session starts. */
	private mode: FocusMode = "pomo";
	private pendingTask?: FocusTask;
	private clockEl?: HTMLElement;
	private ringEl?: SVGCircleElement;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: RepsPlugin,
	) {
		super(leaf);
	}

	getViewType(): string {
		return FOCUS_VIEW;
	}

	getDisplayText(): string {
		return "Focus";
	}

	getIcon(): string {
		return "timer";
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass("reps-focus");
		const { focus } = this.plugin;
		this.registerEvent(focus.on("changed", () => this.render()));
		this.registerEvent(focus.on("tick", () => this.updateClock()));
		const onFile = (file: { path: string }) => {
			if (file.path === this.plugin.focusLogFile()) void this.loadRecords();
		};
		this.registerEvent(this.app.vault.on("modify", onFile));
		this.registerEvent(this.app.vault.on("create", onFile));
		this.registerEvent(this.app.vault.on("delete", onFile));
		await this.loadRecords();
	}

	private async loadRecords(): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(this.plugin.focusLogFile());
		this.records = file instanceof TFile ? parseRecords(await this.app.vault.cachedRead(file)) : [];
		this.render();
	}

	render(): void {
		const root = this.contentEl;
		root.empty();
		const wrap = root.createDiv("reps-focus-wrap");
		this.renderTimer(wrap.createDiv("reps-focus-timer"));
		this.renderStats(wrap.createDiv("reps-focus-stats"));
		this.updateClock();
	}

	// ----------------------------------------------------------------- timer

	private renderTimer(panel: HTMLElement): void {
		const { focus } = this.plugin;
		const session = focus.session;
		const mode = session?.mode ?? this.mode;
		const started = session !== undefined && !isWaiting(session);

		const seg = panel.createDiv("reps-seg");
		for (const [value, label] of [
			["pomo", "Pomo"],
			["stopwatch", "Stopwatch"],
		] as const) {
			const button = seg.createEl("button", { text: label });
			button.toggleClass("is-active", value === mode);
			if (started && value !== mode) {
				button.disabled = true;
				button.setAttr("aria-label", "End the current session first");
			}
			const pick = async () => {
				if (value === mode) return;
				if (session) await focus.stop();
				this.mode = value;
				this.render();
			};
			button.addEventListener("click", () => void pick());
		}

		const task = session ? session.task : this.pendingTask;
		const chip = panel.createDiv({ cls: "reps-focus-task" });
		const pick = chip.createEl("button", { cls: "reps-focus-task-pick" });
		setIcon(pick.createSpan({ cls: "reps-focus-task-icon" }), task ? "circle-dot" : "plus");
		pick.createSpan({ text: task ? displayText(task.text) : "Pick a task" });
		pick.toggleClass("has-task", Boolean(task));
		pick.addEventListener("click", () => this.pickTask());
		if (task) {
			const clear = chip.createEl("button", { cls: "clickable-icon reps-focus-task-clear", attr: { "aria-label": "Clear task" } });
			setIcon(clear, "x");
			clear.addEventListener("click", () => void this.setTask(undefined));
		}

		const ring = panel.createDiv("reps-ring");
		ring.toggleClass("is-break", session !== undefined && session.phase !== "focus");
		const svg = activeDocument.createElementNS(SVG_NS, "svg");
		svg.setAttribute("viewBox", "0 0 220 220");
		const track = circle(svg, "reps-ring-track");
		track.setAttribute("stroke-dasharray", String(RING_LENGTH));
		this.ringEl = circle(svg, "reps-ring-progress");
		this.ringEl.setAttribute("stroke-dasharray", String(RING_LENGTH));
		ring.appendChild(svg);
		if (mode === "pomo") {
			const lengths = ring.createEl("button", {
				cls: "reps-ring-lengths",
				attr: { "aria-label": "Focus and break lengths" },
			});
			lengths.addEventListener("click", (event) => this.showLengthsMenu(event));
		}

		const face = ring.createDiv("reps-ring-face");
		this.clockEl = face.createDiv({ cls: "reps-ring-clock" });
		let label = mode === "stopwatch" ? "Stopwatch" : "Focus";
		if (session && mode === "pomo") label = PHASE_LABEL[session.phase];
		if (session && !isWaiting(session) && !isRunning(session)) label = "Paused";
		face.createDiv({ cls: "reps-ring-phase", text: label });

		if (mode === "pomo") {
			const lengths = focus.lengths();
			const dots = panel.createDiv("reps-focus-dots");
			let filled = session?.streak ?? 0;
			if (session?.phase === "long") filled = lengths.longEvery;
			for (let i = 0; i < lengths.longEvery; i++) dots.createSpan({ cls: i < filled ? "is-done" : "" });
		}

		const controls = panel.createDiv("reps-focus-controls");
		const primary = (text: string, run: () => Promise<void>) =>
			controls.createEl("button", { cls: "reps-focus-primary", text }).addEventListener("click", () => void run());
		const secondary = (text: string, run: () => Promise<void>) =>
			controls.createEl("button", { cls: "reps-focus-secondary", text }).addEventListener("click", () => void run());

		if (!session) {
			primary("Start", () => focus.start(this.mode, this.pendingTask));
		} else if (isWaiting(session)) {
			primary(session.phase === "focus" ? "Start focus" : "Start break", () => focus.resume());
			if (session.phase === "focus") secondary("End", () => focus.stop());
			else secondary("Skip break", () => focus.skip());
		} else if (isRunning(session)) {
			primary("Pause", () => focus.pause());
			secondary("End", () => focus.stop());
		} else {
			primary("Continue", () => focus.resume());
			secondary("End", () => focus.stop());
		}
	}

	private updateClock(): void {
		if (!this.clockEl || !this.ringEl) return;
		const { focus } = this.plugin;
		const session = focus.session;
		const mode = session?.mode ?? this.mode;
		const now = Date.now();
		let progress = 0;
		let text: string;

		if (!session) {
			text = mode === "pomo" ? formatClock(phaseLength("focus", focus.lengths())) : formatClock(0);
		} else if (mode === "pomo") {
			const elapsed = Math.min(elapsedMs(session, now), session.length);
			text = formatClock(session.length - elapsed);
			progress = elapsed / session.length;
		} else {
			const elapsed = elapsedMs(session, now);
			text = formatClock(elapsed);
			progress = (elapsed % 3_600_000) / 3_600_000;
		}

		this.clockEl.setText(text);
		this.ringEl.setAttribute("stroke-dashoffset", String(RING_LENGTH * (1 - progress)));
	}

	private showLengthsMenu(event: MouseEvent): void {
		const s = this.plugin.settings;
		const menu = new Menu();
		const set = async (patch: Partial<RepsSettings>) => {
			Object.assign(s, patch);
			await this.plugin.focus.lengthsChanged();
		};

		const presets = [...PRESETS];
		if (!presets.some(([f, b]) => f === s.focusMinutes && b === s.shortBreakMinutes)) {
			presets.unshift([s.focusMinutes, s.shortBreakMinutes]);
		}
		for (const [focus, rest] of presets) {
			menu.addItem((item) =>
				item
					.setTitle(`${focus} min focus, ${rest} min break`)
					.setChecked(s.focusMinutes === focus && s.shortBreakMinutes === rest)
					.onClick(() => set({ focusMinutes: focus, shortBreakMinutes: rest })),
			);
		}
		menu.addSeparator();
		for (const minutes of LONG_BREAKS) {
			menu.addItem((item) =>
				item
					.setTitle(`Long break: ${minutes} min`)
					.setChecked(s.longBreakMinutes === minutes)
					.onClick(() => set({ longBreakMinutes: minutes })),
			);
		}
		menu.addSeparator();
		for (const count of LONG_EVERY) {
			menu.addItem((item) =>
				item
					.setTitle(`Long break after ${count} sessions`)
					.setChecked(s.longBreakEvery === count)
					.onClick(() => set({ longBreakEvery: count })),
			);
		}
		menu.showAtMouseEvent(event);
	}

	private pickTask(): void {
		const refs = focusCandidates(this.plugin.store.all());
		new TaskPickModal(this.app, refs, (ref) => void this.setTask({ text: ref.task.text, id: ref.id })).open();
	}

	private async setTask(task: FocusTask | undefined): Promise<void> {
		if (this.plugin.focus.session) {
			await this.plugin.focus.setTask(task);
		} else {
			this.pendingTask = task;
			this.render();
		}
	}

	// ----------------------------------------------------------------- stats

	private renderStats(panel: HTMLElement): void {
		const today = todayISO();
		const summary = summarize(this.records, today);

		const cards = panel.createDiv("reps-focus-cards");
		card(cards, String(summary.todayPomos), "Pomos today");
		card(cards, formatMinutes(summary.todayMinutes), "Focus today");
		card(cards, formatMinutes(summary.weekMinutes), "Last 7 days");

		section(panel, "Last 7 days");
		const chart = panel.createDiv("reps-focus-chart");
		const max = Math.max(60, ...summary.byDay.map(([, minutes]) => minutes));
		for (const [day, minutes] of summary.byDay) {
			const col = chart.createDiv("reps-focus-col");
			col.toggleClass("is-today", day === today);
			col.setAttr("aria-label", `${weekday(day, "long")}: ${formatMinutes(minutes)}`);
			const barWrap = col.createDiv("reps-focus-col-bar");
			const bar = barWrap.createDiv("reps-focus-col-fill");
			bar.style.height = `${(minutes / max) * 100}%`;
			col.createDiv({ cls: "reps-focus-col-day", text: weekday(day, "narrow") });
		}

		if (summary.byTag.length) {
			section(panel, "By tag, last 7 days");
			const tags = panel.createDiv("reps-focus-tags");
			const top = summary.byTag[0][1];
			for (const [tag, minutes] of summary.byTag.slice(0, TAG_LIMIT)) {
				const row = tags.createDiv("reps-focus-tag");
				row.createSpan({ cls: "reps-focus-tag-name", text: tag || "No tag" });
				const track = row.createDiv("reps-focus-tag-track");
				track.createDiv("reps-focus-tag-fill").style.width = `${(minutes / top) * 100}%`;
				row.createSpan({ cls: "reps-focus-tag-time", text: formatMinutes(minutes) });
			}
		}

		section(panel, "Today");
		const list = panel.createDiv("reps-focus-list");
		if (!summary.today.length) {
			list.createDiv({ cls: "reps-focus-empty", text: "Finished sessions show up here and in your focus log." });
		}
		for (const record of summary.today) {
			const row = list.createDiv("reps-focus-row");
			row.createSpan({ cls: "reps-focus-row-time", text: `${record.start}–${record.end}` });
			row.createSpan({ cls: "reps-focus-row-mark", text: record.mode === "pomo" ? "🍅" : "⏱" });
			row.createSpan({ cls: "reps-focus-row-text", text: record.text ? displayText(record.text) : "Focus" });
			row.createSpan({ cls: "reps-focus-row-min", text: formatMinutes(record.minutes) });
		}

		const open = panel.createEl("button", { cls: "reps-link-btn reps-focus-open", text: "Open focus log" });
		open.addEventListener("click", () => void this.app.workspace.openLinkText(this.plugin.focusLogFile(), "", false));
	}
}

function circle(svg: SVGSVGElement, cls: string): SVGCircleElement {
	const el = activeDocument.createElementNS(SVG_NS, "circle");
	el.setAttribute("class", cls);
	el.setAttribute("cx", "110");
	el.setAttribute("cy", "110");
	el.setAttribute("r", String(RING_RADIUS));
	svg.appendChild(el);
	return el;
}

function card(parent: HTMLElement, value: string, label: string): void {
	const el = parent.createDiv("reps-focus-card");
	el.createDiv({ cls: "reps-focus-card-value", text: value });
	el.createDiv({ cls: "reps-focus-card-label", text: label });
}

function section(parent: HTMLElement, title: string): void {
	parent.createDiv({ cls: "reps-focus-section", text: title });
}

function weekday(iso: string, style: "long" | "narrow"): string {
	return fromISODate(iso).toLocaleDateString(undefined, { weekday: style });
}
