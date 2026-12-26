import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: ["tests/obsidian/**/*.e2e.ts"],
		testTimeout: 30_000,
		hookTimeout: 60_000,
		// Each file opens an Obsidian of its own.
		maxWorkers: 2,
	},
});
