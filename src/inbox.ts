import { App, TFile, normalizePath } from "obsidian";

/** A vault path to a note: normalized, with `.md` added if missing. */
export function notePath(path: string, fallback: string): string {
	const normalized = normalizePath(path.trim() || fallback);
	return normalized.toLowerCase().endsWith(".md") ? normalized : `${normalized}.md`;
}

export function inboxFilePath(path: string): string {
	return notePath(path, "Inbox.md");
}

/** Appends one line to the inbox note, creating the note and its folder if needed. */
export async function appendToInbox(app: App, path: string, line: string): Promise<TFile> {
	return appendLine(app, inboxFilePath(path), line);
}

/** Appends one line to a note, creating the note and its folder if needed. */
export async function appendLine(app: App, filePath: string, line: string): Promise<TFile> {
	const existing = app.vault.getAbstractFileByPath(filePath);

	if (existing instanceof TFile) {
		await app.vault.process(existing, (data) => {
			const separator = data.length > 0 && !data.endsWith("\n") ? "\n" : "";
			return `${data}${separator}${line}\n`;
		});
		return existing;
	}
	if (existing) {
		throw new Error(`${filePath} is a folder, not a note`);
	}

	const folder = filePath.includes("/") ? filePath.slice(0, filePath.lastIndexOf("/")) : "";
	if (folder && !app.vault.getAbstractFileByPath(folder)) {
		await app.vault.createFolder(folder);
	}
	return app.vault.create(filePath, `${line}\n`);
}
