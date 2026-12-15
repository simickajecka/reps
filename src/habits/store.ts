import { App, Events, TFile, normalizePath } from "obsidian";
import { type HabitInfo, type NewHabit, SECTIONS, habitNote, readHabit, setCheckin } from "./note";
import { type Checkin, checkinValue, isComplete } from "./schedule";

export interface Habit extends HabitInfo {
	path: string;
}

/** Habit notes in the habits folder, kept up to date. Fires "changed". */
export class HabitStore extends Events {
	private byPath = new Map<string, Habit>();

	constructor(
		private readonly app: App,
		private readonly folder: () => string,
	) {
		super();
	}

	/** Sorted by section, then name. */
	all(): Habit[] {
		return Array.from(this.byPath.values()).sort(
			(a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) || a.name.localeCompare(b.name),
		);
	}

	active(): Habit[] {
		return this.all().filter((h) => !h.archived);
	}

	get(path: string): Habit | undefined {
		return this.byPath.get(path);
	}

	folderPath(): string {
		return normalizePath(this.folder().trim() || "Habits");
	}

	inFolder(path: string): boolean {
		return path.startsWith(`${this.folderPath()}/`) && path.toLowerCase().endsWith(".md");
	}

	async rebuild(): Promise<void> {
		this.byPath.clear();
		const files = this.app.vault.getMarkdownFiles().filter((f) => this.inFolder(f.path));
		await Promise.all(files.map((file) => this.index(file, false)));
		this.trigger("changed");
	}

	async index(file: TFile, notify = true): Promise<void> {
		if (!this.inFolder(file.path)) {
			if (this.byPath.delete(file.path) && notify) this.trigger("changed");
			return;
		}
		const content = await this.app.vault.cachedRead(file);
		const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
		this.byPath.set(file.path, { ...readHabit(file.basename, frontmatter, content), path: file.path });
		if (notify) this.trigger("changed");
	}

	remove(path: string): void {
		if (this.byPath.delete(path)) this.trigger("changed");
	}

	async setCheckin(habit: Habit, date: string, checkin: Checkin | null): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(habit.path);
		if (!(file instanceof TFile)) throw new Error(`${habit.path} no longer exists`);
		// Show the change straight away; the note's change event confirms it.
		if (checkin) habit.checkins.set(date, checkin);
		else habit.checkins.delete(date);
		this.trigger("changed");
		await this.app.vault.process(file, (data) => setCheckin(data, date, checkin));
	}

	async create(name: string, habit: NewHabit): Promise<TFile> {
		const clean = name.replace(/[\\/:*?"<>|#^[\]]/g, "").trim();
		if (!clean) throw new Error("Give the habit a name.");
		const folder = this.folderPath();
		const path = normalizePath(`${folder}/${clean}.md`);
		if (this.app.vault.getAbstractFileByPath(path)) throw new Error(`${clean} already exists.`);
		if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
		return this.app.vault.create(path, habitNote(habit));
	}

	async setArchived(habit: Habit, archived: boolean): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(habit.path);
		if (!(file instanceof TFile)) return;
		await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
			if (archived) fm.archived = true;
			else delete fm.archived;
		});
	}
}

/**
 * What one tap on a habit's check button does: a plain habit toggles; an
 * amount habit counts up by one, and a full one is cleared.
 */
export function tapCheckin(habit: Habit, date: string): Checkin | null {
	const current = habit.checkins.get(date);
	const goal = habit.rules.goal;
	if (goal <= 1) return isComplete(current, 1) ? null : { date, done: true, note: current?.note };
	const value = checkinValue(current, goal);
	if (value >= goal) return null;
	return { date, done: false, amount: Math.floor(value) + 1, note: current?.note };
}

/** Marks a day fully done, or clears it if it already is. */
export function toggleCheckin(habit: Habit, date: string): Checkin | null {
	return isComplete(habit.checkins.get(date), habit.rules.goal) ? null : { date, done: true, note: habit.checkins.get(date)?.note };
}
