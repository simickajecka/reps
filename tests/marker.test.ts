import { describe, expect, it } from "vitest";
import { write } from "../src/view/marker";

describe("marker handwriting", () => {
	it("writes the same year the same way every time", () => {
		expect(write("2027")).toEqual(write("2027"));
		expect(write("2027").path).not.toBe(write("2028").path);
	});

	it("writes every digit and Roman numeral, inside its field", () => {
		const numerals = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
		for (const text of ["0123456789", "1999", "2026", "2100", ...numerals]) {
			const { path, width, height } = write(text);
			const numbers = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
			expect(numbers.every(Number.isFinite)).toBe(true);
			const [xs, ys] = [0, 1].map((odd) => numbers.filter((_, i) => i % 2 === odd));
			expect(Math.min(...xs, ...ys)).toBeGreaterThan(0);
			expect(Math.max(...xs)).toBeLessThan(width);
			expect(Math.max(...ys)).toBeLessThan(height);
		}
	});
});
