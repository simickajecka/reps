/** Task text for display: no tags, links shown by their label. */
export function displayText(text: string): string {
	const cleaned = text
		.replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/(^|\s)#[^\s#]+/g, "$1")
		.replace(/\s+/g, " ")
		.trim();
	return cleaned || text;
}
