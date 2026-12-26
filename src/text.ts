// Obsidian's own rule for tags: no spaces or punctuation, and not digits alone, so "#3" is just text.
const TAG_CHAR = "[^\\s\\u2000-\\u206F\\u2E00-\\u2E7F'!\"#$%&()*+,.:;<=>?@^`{|}~\\[\\]\\\\]";
const TAG_RE = new RegExp(`(^|\\s)(#(?!\\d+(?!${TAG_CHAR}))${TAG_CHAR}+)`, "gu");

/** The tags in a text, with their #. */
export function tagsIn(text: string): string[] {
	return Array.from(text.matchAll(TAG_RE), (m) => m[2]);
}

/** The line ending a note uses. If it has both, Windows wins, so that writing it back settles on one. */
export function lineEnding(text: string): string {
	return text.includes("\r\n") ? "\r\n" : "\n";
}

/** A note's text with more lines at the end, in the note's own line ending. */
export function withLines(text: string, added: string): string {
	const eol = lineEnding(text);
	const gap = text && !text.endsWith("\n") ? eol : "";
	return `${text}${gap}${added.split(/\r?\n/).join(eol)}${eol}`;
}

/** Task text for display: no tags, links shown by their label. */
export function displayText(text: string): string {
	const cleaned = text
		.replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(TAG_RE, "$1")
		.replace(/\s+/g, " ")
		.trim();
	return cleaned || text;
}
