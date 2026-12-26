import { describe, expect, it } from "vitest";
import { displayText, lineEnding, tagsIn, withLines } from "../src/text";

describe("tags", () => {
	it("ends a tag at punctuation, like Obsidian", () => {
		expect(tagsIn("read #study, then #uni/ml-2 #učenje.")).toEqual(["#study", "#uni/ml-2", "#učenje"]);
	});

	it("doesn't take a number for a tag", () => {
		expect(tagsIn("read paper #3 #2027 #3d #y2027")).toEqual(["#3d", "#y2027"]);
		expect(displayText("read paper #3 #study")).toBe("read paper #3");
	});
});

describe("adding lines to a note", () => {
	it("uses the note's own line ending", () => {
		expect(withLines("", "- [ ] a")).toBe("- [ ] a\n");
		expect(withLines("# Tasks", "- [ ] a\n  - [ ] b")).toBe("# Tasks\n- [ ] a\n  - [ ] b\n");
		expect(withLines("# Tasks\r\n", "- [ ] a\n  - [ ] b")).toBe("# Tasks\r\n- [ ] a\r\n  - [ ] b\r\n");
	});

	it("settles on Windows line endings when a note has both", () => {
		expect(lineEnding("a\r\nb\nc")).toBe("\r\n");
		expect(lineEnding("a\nb")).toBe("\n");
	});
});
