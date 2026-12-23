import { App, Events, TAbstractFile, TFile } from "obsidian";
import { type TaskLine, parseTaskLine, removeTask } from "./line";

export interface TaskRef {
	/** path:line; changes when lines above the task move. */
	id: string;
	path: string;
	line: number;
	/** The line as it was read, used to find it again before writing. */
	raw: string;
	task: TaskLine;
}

interface TasksApiV1 {
	executeToggleTaskDoneCommand(line: string, path: string): string;
}

/**
 * Every task in the vault, kept up to date from metadata cache events.
 * Fires "changed" when the set of tasks changes.
 */
export class TaskStore extends Events {
	private readonly byFile = new Map<string, TaskRef[]>();

	constructor(
		private readonly app: App,
		private readonly requiredTag: () => string,
	) {
		super();
	}

	all(): TaskRef[] {
		return Array.from(this.byFile.values()).flat();
	}

	async rebuild(): Promise<void> {
		this.byFile.clear();
		await Promise.all(this.app.vault.getMarkdownFiles().map((file) => this.indexFile(file, false)));
		this.trigger("changed");
	}

	async indexFile(file: TFile, notify = true): Promise<void> {
		const items = this.app.metadataCache
			.getFileCache(file)
			?.listItems?.filter((item) => item.task !== undefined);

		if (!items?.length) {
			if (this.byFile.delete(file.path) && notify) this.trigger("changed");
			return;
		}

		const lines = (await this.app.vault.cachedRead(file)).split(/\r?\n/);
		const tag = this.requiredTag().toLowerCase();
		const refs: TaskRef[] = [];
		for (const item of items) {
			const line = item.position.start.line;
			const raw = lines[line];
			if (raw === undefined) continue;
			const task = parseTaskLine(raw);
			if (!task) continue;
			if (tag && !task.tags.some((t) => t.toLowerCase() === tag)) continue;
			refs.push({ id: `${file.path}:${line}`, path: file.path, line, raw, task });
		}

		if (refs.length) this.byFile.set(file.path, refs);
		else this.byFile.delete(file.path);
		if (notify) this.trigger("changed");
	}

	remove(file: TAbstractFile | string): void {
		const path = typeof file === "string" ? file : file.path;
		if (this.byFile.delete(path)) this.trigger("changed");
	}

	/** Rewrites one task line. Throws if the line can't be found any more. */
	async updateLine(ref: TaskRef, transform: (line: string) => string): Promise<void> {
		await this.editFile(ref, (lines, index, eol) => {
			lines[index] = transform(lines[index]).split("\n").join(eol);
			return lines;
		});
	}

	/** Deletes one task line from its note. */
	async removeLine(ref: TaskRef): Promise<void> {
		await this.editFile(ref, removeTask);
	}

	private async editFile(
		ref: TaskRef,
		change: (lines: string[], index: number, eol: string) => string[],
	): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(ref.path);
		if (!(file instanceof TFile)) throw new Error(`${ref.path} no longer exists`);

		await this.app.vault.process(file, (data) => {
			const eol = data.includes("\r\n") ? "\r\n" : "\n";
			const lines = data.split(eol);
			let index = ref.line;
			if (lines[index] !== ref.raw) {
				index = lines.indexOf(ref.raw);
				if (index < 0) throw new Error("The task changed since it was loaded. Try again.");
			}
			return change(lines, index, eol).join(eol);
		});
	}

	/**
	 * Uses the Tasks plugin when it's installed, so recurring tasks get their
	 * next occurrence and the user's Tasks settings apply.
	 */
	tasksApi(): TasksApiV1 | undefined {
		const plugins = (this.app as unknown as { plugins?: { getPlugin(id: string): unknown } }).plugins;
		const tasks = plugins?.getPlugin("obsidian-tasks-plugin") as { apiV1?: TasksApiV1 } | null | undefined;
		return tasks?.apiV1;
	}
}
