// Starts a separate copy of Obsidian with an empty vault in a temporary folder,
// and uses Reps there with real clicks and key presses. Your own vaults and
// settings aren't touched, and the folder is deleted afterwards.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll } from "vitest";
import { addDays, todayISO } from "../../src/dates";

const PLUGIN_FILES = ["main.js", "manifest.json", "styles.css"];
const VAULT_ID = "7265707374657374";
/** One hour in the planner, in pixels. */
export const HOUR = 48;

export const day = (offset: number): string => addDays(todayISO(), offset);
export const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Code that finds an element, for `click`, `rect` and the rest. */
export function el(selector: string, text?: string): string {
	const all = `$$(${JSON.stringify(selector)})`;
	return text === undefined ? `${all}[0]` : `${all}.find((e) => e.innerText.includes(${JSON.stringify(text)}))`;
}
export const button = (text: string, scope = "") => `$$(${JSON.stringify(`${scope} button`)}).find((b) => b.innerText.trim() === ${JSON.stringify(text)})`;
export const block = (text: string) => el(".reps-body .reps-block", text);
export const bar = (text: string) => el(".reps-body .reps-bar", text);

interface Box {
	x: number;
	y: number;
	left: number;
	top: number;
	width: number;
	height: number;
}
interface Point {
	x: number;
	y: number;
}

// ------------------------------------------------------------ one window

const KEY_CODES: Record<string, number> = { Enter: 13, Escape: 27, "1": 49, "2": 50, "3": 51 };

/** One window of Obsidian, driven over the Chrome DevTools Protocol. */
export class Page {
	readonly errors: string[] = [];
	private readonly waiting = new Map<number, (message: any) => void>();
	private lastId = 0;

	private constructor(private readonly socket: WebSocket) {
		socket.onmessage = ({ data }) => {
			const message = JSON.parse(String(data));
			if (message.id) {
				this.waiting.get(message.id)?.(message);
				this.waiting.delete(message.id);
			} else if (message.method === "Runtime.exceptionThrown") {
				const { exception, text } = message.params.exceptionDetails;
				this.errors.push(exception?.description ?? text);
			}
		};
	}

	static async connect(url: string): Promise<Page> {
		const socket = new WebSocket(url);
		await new Promise((resolve, reject) => {
			socket.onopen = resolve;
			socket.onerror = () => reject(new Error("Couldn't connect to Obsidian"));
		});
		const page = new Page(socket);
		await page.send("Runtime.enable");
		await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
		return page;
	}

	close(): void {
		this.socket.close();
	}

	async send(method: string, params: object = {}): Promise<any> {
		const id = ++this.lastId;
		const reply = new Promise<any>((resolve) => this.waiting.set(id, resolve));
		this.socket.send(JSON.stringify({ id, method, params }));
		const { result, error } = await reply;
		if (error) throw new Error(`${method}: ${error.message}`);
		return result;
	}

	/** Runs code in the window. It can use `app`, `reps`, `$`, `$$` and `wait`. */
	async js(code: string): Promise<any> {
		const { result, exceptionDetails } = await this.send("Runtime.evaluate", {
			expression: `(async () => {
				const app = window.app ?? window.opener?.app;
				const reps = app?.plugins?.plugins.reps;
				const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
				const wait = (ms) => new Promise((r) => setTimeout(r, ms));
				${code}
			})()`,
			awaitPromise: true,
			returnByValue: true,
			userGesture: true,
		});
		if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
		return result.value;
	}

	/** Waits until the expression is true. */
	async until(expression: string, seconds = 8): Promise<void> {
		const end = Date.now() + seconds * 1000;
		for (;;) {
			// A window that is just loading can't answer yet.
			if (await this.js(`return Boolean(${expression})`).catch(() => false)) return;
			if (Date.now() > end) throw new Error(`Waited ${seconds} s for: ${expression}`);
			await wait(50);
		}
	}

	async rect(target: string): Promise<Box> {
		await this.until(`(${target})?.getClientRects().length`);
		return this.js(`const e = ${target}; e.scrollIntoView({ block: "nearest", behavior: "instant" }); const r = e.getBoundingClientRect();
			return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, width: r.width, height: r.height }`);
	}

	text(target: string): Promise<string | undefined> {
		return this.js(`return (${target})?.innerText.replace(/\\s*\\n+\\s*/g, " | ").trim()`);
	}

	count(selector: string): Promise<number> {
		return this.js(`return $$(${JSON.stringify(selector)}).filter((e) => e.getClientRects().length).length`);
	}

	// ------------------------------------------------------- mouse and keys

	private mouse(type: string, at: Point, name: "left" | "right" | "none" = "left"): Promise<any> {
		const buttons = type === "mouseReleased" || name === "none" ? 0 : name === "left" ? 1 : 2;
		return this.send("Input.dispatchMouseEvent", { type, ...at, button: name, buttons, clickCount: 1 });
	}

	async click(target: string | Point, name: "left" | "right" = "left"): Promise<void> {
		const { x, y } = typeof target === "string" ? await this.rect(target) : target;
		await this.mouse("mouseMoved", { x, y }, "none");
		await this.mouse("mousePressed", { x, y }, name);
		await this.mouse("mouseReleased", { x, y }, name);
		await wait(150);
	}

	/** Drags from one point to another. `escape` presses Esc before letting go. */
	async drag(from: Point, to: Point, { escape = false } = {}): Promise<void> {
		await this.mouse("mouseMoved", from, "none");
		await this.mouse("mousePressed", from);
		for (let i = 1; i <= 8; i++) {
			await this.mouse("mouseMoved", { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
			await wait(15);
		}
		if (escape) await this.press("Escape");
		await this.mouse("mouseReleased", to);
		await wait(150);
	}

	async tap(target: string | Point): Promise<void> {
		const { x, y } = typeof target === "string" ? await this.rect(target) : target;
		await this.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
		await wait(40);
		await this.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
		await wait(300);
	}

	/** Chooses an item in the menu of a task. */
	async menu(target: string, item: string): Promise<void> {
		await this.click(target, "right");
		await this.click(`$$(".menu .menu-item").find((e) => e.innerText.trim() === ${JSON.stringify(item)})`);
	}

	async type(text: string): Promise<void> {
		await this.send("Input.insertText", { text });
		await wait(100);
	}

	async press(key: string): Promise<void> {
		const digit = /^\d$/.test(key);
		const event = { key, code: digit ? `Digit${key}` : key, windowsVirtualKeyCode: KEY_CODES[key], text: key === "Enter" ? "\r" : digit ? key : undefined };
		await this.send("Input.dispatchKeyEvent", { type: "keyDown", ...event });
		await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...event, text: undefined });
		await wait(150);
	}

	/** Fills in a field that the keyboard can't, like a date. */
	async fill(label: string, value: string): Promise<void> {
		await this.js(`const i = $(${JSON.stringify(`.modal [aria-label="${label}"]`)}); i.value = ${JSON.stringify(value)};
			for (const type of ["input", "change"]) i.dispatchEvent(new Event(type, { bubbles: true }))`);
	}

	async size(width: number, height: number, phone = false): Promise<void> {
		await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: phone });
		await this.send("Emulation.setTouchEmulationEnabled", { enabled: phone });
	}

	async picture(file: string): Promise<void> {
		const { data } = await this.send("Page.captureScreenshot", { format: "png" });
		await mkdir(path.dirname(file), { recursive: true });
		await writeFile(file, Buffer.from(data, "base64"));
	}
}

// ------------------------------------------------------- the whole program

function programPath(): string {
	const usual: Partial<Record<NodeJS.Platform, string>> = {
		win32: path.join(process.env.LOCALAPPDATA ?? "", "Programs", "Obsidian", "Obsidian.exe"),
		darwin: "/Applications/Obsidian.app/Contents/MacOS/Obsidian",
		linux: "/usr/bin/obsidian",
	};
	const file = process.env.OBSIDIAN_PATH ?? usual[process.platform] ?? "";
	if (!existsSync(file)) throw new Error("Obsidian isn't in its usual place. Set OBSIDIAN_PATH to the program.");
	return file;
}

/**
 * Obsidian updates itself by downloading an .asar file next to its settings.
 * The newest one is used, so the tests run on the version you have.
 */
function newestVersion(): string | undefined {
	if (process.env.OBSIDIAN_ASAR) return process.env.OBSIDIAN_ASAR;
	const folder = {
		win32: path.join(process.env.APPDATA ?? "", "obsidian"),
		darwin: path.join(homedir(), "Library", "Application Support", "obsidian"),
	}[process.platform as string] ?? path.join(homedir(), ".config", "obsidian");
	if (!existsSync(folder)) return undefined;
	const versions = readdirSync(folder).filter((name) => /^obsidian-[\d.]+\.asar$/.test(name));
	versions.sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
	const newest = versions.pop();
	return newest && path.join(folder, newest);
}

function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.on("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			server.close(() => resolve(typeof address === "object" && address ? address.port : 0));
		});
	});
}

export class Obsidian {
	page!: Page;
	private folder = "";
	private port = 0;
	private program?: ChildProcess;
	private readonly others: Page[] = [];

	private get vault(): string {
		return path.join(this.folder, "vault");
	}

	private get pluginFolder(): string {
		return path.join(this.vault, ".obsidian", "plugins", "reps");
	}

	/** Makes the vault. `prepare` can add files to it before Obsidian opens. */
	async start(prepare?: (vault: string) => Promise<void>): Promise<void> {
		this.folder = await mkdtemp(path.join(tmpdir(), "reps-test-"));
		const profile = path.join(this.folder, "profile");
		await mkdir(profile);
		await mkdir(this.pluginFolder, { recursive: true });
		for (const file of PLUGIN_FILES) await copyFile(file, path.join(this.pluginFolder, file));
		await writeFile(path.join(this.vault, ".obsidian", "community-plugins.json"), `["reps"]`);
		const version = newestVersion();
		if (version) await copyFile(version, path.join(profile, path.basename(version)));
		const vaults = { [VAULT_ID]: { path: this.vault, ts: Date.now(), open: true } };
		await writeFile(path.join(profile, "obsidian.json"), JSON.stringify({ vaults, updateDisabled: true }));
		await prepare?.(this.vault);
		await this.open();
	}

	private async open(): Promise<void> {
		this.port = await freePort();
		this.program = spawn(
			programPath(),
			[
				`--user-data-dir=${path.join(this.folder, "profile")}`,
				`--remote-debugging-port=${this.port}`,
				"--remote-debugging-address=127.0.0.1",
				"--disable-backgrounding-occluded-windows",
				"--disable-renderer-backgrounding",
			],
			{ stdio: "ignore" },
		);
		this.page = await this.connect((url) => url.includes("index.html"));
		await this.page.size(1200, 1000);
		await this.ready();
	}

	private async connect(wanted: (url: string) => boolean): Promise<Page> {
		for (let tries = 0; tries < 300; tries++) {
			try {
				const list: { type: string; url: string; webSocketDebuggerUrl: string }[] = await (await fetch(`http://127.0.0.1:${this.port}/json`)).json();
				const found = list.find((target) => target.type === "page" && wanted(target.url));
				if (found) return await Page.connect(found.webSocketDebuggerUrl);
			} catch {
				// Not listening yet.
			}
			await wait(100);
		}
		throw new Error("Obsidian didn't open");
	}

	private async ready(): Promise<void> {
		await this.page.until("window.app?.workspace?.layoutReady", 30);
		if (await this.page.js("return app.plugins.isEnabled()")) {
			await this.page.until("reps?.store");
			return;
		}
		// The first time, Obsidian asks if it may run the vault's plugins. Allow it and load the window again,
		// so that Reps starts together with Obsidian as it does every day. Some bugs only show then.
		await this.page.js("await app.plugins.setEnable(true); window.isOld = true; setTimeout(() => location.reload(), 0)");
		await this.page.until(`!window.isOld && window.app?.workspace?.layoutReady && reps?.store && !$(".modal-container")`, 30);
	}

	/** Closes Obsidian and opens it again. `between` can change files while it's closed. */
	async restart(between?: (pluginFolder: string) => Promise<void>): Promise<void> {
		await this.quit();
		await between?.(this.pluginFolder);
		await this.open();
	}

	private async quit(): Promise<void> {
		const program = this.program;
		if (!program || program.exitCode !== null) return;
		const closed = new Promise((resolve) => program.once("exit", resolve));
		const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${this.port}/json/version`)).json();
		const browser = new WebSocket(webSocketDebuggerUrl);
		await new Promise((resolve) => (browser.onopen = resolve));
		browser.send(JSON.stringify({ id: 1, method: "Browser.close" }));
		await Promise.race([closed, wait(8000).then(() => program.kill())]);
		await closed;
	}

	async stop(): Promise<void> {
		try {
			await this.quit();
		} finally {
			this.program?.kill();
			if (this.folder) await rm(this.folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
		}
	}

	/** Obsidian's own phone mode, as close as a computer gets. */
	async phone(width: number, height: number): Promise<void> {
		await this.page.size(width, height, true);
		// It loads the window again, which cuts off this call.
		await Promise.race([this.page.js("app.emulateMobile(true)").catch(() => undefined), wait(1000)]);
		await this.page.until(`document.body.classList.contains("is-phone")`, 20);
		await this.ready();
	}

	/** The planner in a window of its own. */
	async popout(): Promise<Page> {
		await this.page.js(`app.workspace.detachLeavesOfType("reps-planner");
			const leaf = app.workspace.openPopoutLeaf({ size: { width: 1100, height: 900 } });
			await leaf.setViewState({ type: "reps-planner", active: true })`);
		const page = await this.connect((url) => url === "about:blank");
		this.others.push(page);
		await page.size(1200, 1000);
		await page.until(`$(".reps-planner .reps-body")`);
		return page;
	}

	// -------------------------------------------------------------- vault

	async read(note: string): Promise<string> {
		return (await readFile(path.join(this.vault, note), "utf8").catch(() => "")) as string;
	}

	/** The lines of a note that have this text. */
	async lines(text: string, note = "Inbox.md"): Promise<string[]> {
		return (await this.read(note)).split(/\r?\n/).filter((line) => line.includes(text));
	}

	/** Writes a note from outside, as a sync app does. */
	async writeOutside(note: string, text: string): Promise<void> {
		await writeFile(path.join(this.vault, note), text);
	}

	async writeSettings(change: object): Promise<void> {
		await changeData(this.pluginFolder, change);
	}

	/** Leaves only these notes in the vault, and waits until Reps knows their tasks. */
	async notes(notes: Record<string, string>): Promise<void> {
		await this.page.js(`const notes = ${JSON.stringify(notes)};
			$$(".notice").forEach((n) => n.remove());
			for (const f of app.vault.getMarkdownFiles()) if (!(f.path in notes)) await app.vault.delete(f, true);
			for (const f of app.vault.getAllLoadedFiles()) if (f.children && f.path !== "/" && !f.children.length) await app.vault.delete(f, true);
			for (const [path, text] of Object.entries(notes)) {
				const old = app.vault.getAbstractFileByPath(path), folder = path.split("/").slice(0, -1).join("/");
				if (old) await app.vault.modify(old, text);
				else {
					if (folder && !app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
					await app.vault.create(path, text);
				}
			}`);
		const tasks = Object.values(notes)
			.flatMap((text) => text.split(/\r?\n/))
			.filter((line) => /^[\s>]*[-*+] \[.\] /.test(line));
		await this.page.until(`JSON.stringify(reps.store.all().map((r) => r.raw).sort()) === ${JSON.stringify(JSON.stringify(tasks.sort()))}`);
	}

	/** Opens the planner on today, with the calendar at an hour of the day. */
	async planner(view: "Day" | "3 days" | "Week" | "Month" | "Year" = "Day", hour = 8): Promise<void> {
		await this.command("open-planner");
		await this.page.until(`$(".reps-planner .reps-body")`);
		await this.page.js(`app.workspace.leftSplit.collapse(); app.workspace.rightSplit.collapse();
			const click = (t) => $$(".reps-planner button").find((b) => b.innerText.trim() === t)?.click(); click(${JSON.stringify(view)}); click("Today");
			const { view } = app.workspace.getLeavesOfType("reps-planner")[0]; await wait(150); view.refresh();
			const body = $(".reps-planner .reps-timeline"); if (body) body.scrollTop = ${hour * HOUR}; await wait(50)`);
	}

	/** Where an hour of a day is on the screen. */
	async hour(date: string, hour: number): Promise<Point> {
		return this.page.js(`const r = $(".reps-tl-col[data-day='${date}']").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + ${hour * HOUR} }`);
	}

	async command(id: string): Promise<void> {
		await this.page.js(`app.commands.executeCommandById("reps:${id}")`);
		await wait(200);
	}

	/** What an obsidian:// link does, without asking the system to open it. */
	async link(action: string, params: Record<string, string> = {}): Promise<void> {
		await this.page.js(`app.workspace.protocolHandler.dispatch(${JSON.stringify({ action, ...params })})`);
		await wait(200);
	}

	notices(): Promise<string[]> {
		return this.page.js(`return $$(".notice").map((n) => n.innerText)`);
	}

	/** Errors since the last time, in any window. */
	takeErrors(): string[] {
		return [this.page, ...this.others].flatMap((page) => page?.errors.splice(0) ?? []);
	}

	async closeBoxes(): Promise<void> {
		for (let i = 0; i < 3 && (await this.page.count(".modal, .menu")); i++) await this.page.press("Escape");
	}
}

/** Changes the settings Reps saved. */
export async function changeData(pluginFolder: string, change: object): Promise<void> {
	const file = path.join(pluginFolder, "data.json");
	const data = existsSync(file) ? JSON.parse(await readFile(file, "utf8")) : {};
	await writeFile(file, JSON.stringify({ ...data, ...change }, null, 2));
}

/** One Obsidian for all tests in a file. A test also fails when anything threw an error. */
export function useObsidian(prepare?: (vault: string) => Promise<void>): Obsidian {
	const obsidian = new Obsidian();
	beforeAll(() => obsidian.start(prepare));
	afterEach(async ({ task }) => {
		if (task.result?.state === "fail") {
			const name = task.name.replace(/[^\w]+/g, "-").toLowerCase();
			await obsidian.page.picture(path.join("tests", "obsidian", "failed", `${name}.png`)).catch(() => undefined);
		}
		await obsidian.closeBoxes();
		const errors = obsidian.takeErrors();
		if (errors.length) throw new Error(`Errors in Obsidian:\n${errors.join("\n")}`);
	});
	afterAll(() => obsidian.stop());
	return obsidian;
}
