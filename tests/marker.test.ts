import { describe, expect, it } from "vitest";
import { writeDigits } from "../src/view/marker";

describe("marker handwriting", () => {
	it("writes the same year the same way every time", () => {
		expect(writeDigits("2027")).toEqual(writeDigits("2027"));
		expect(writeDigits("2027").path).not.toBe(writeDigits("2028").path);
	});

	it("writes every digit, inside its field", () => {
		for (const digits of ["0123456789", "1999", "2026", "2100"]) {
			const { path, width, height } = writeDigits(digits);
			const numbers = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
			expect(numbers.every(Number.isFinite)).toBe(true);
			const [xs, ys] = [0, 1].map((odd) => numbers.filter((_, i) => i % 2 === odd));
			expect(Math.min(...xs, ...ys)).toBeGreaterThan(0);
			expect(Math.max(...xs)).toBeLessThan(width);
			expect(Math.max(...ys)).toBeLessThan(height);
		}
	});
});
