// Minimal stand-in for the parts of the Obsidian API the planner and quick add use.
import { ICONS } from "./icons";

const proto = HTMLElement.prototype as any;
function make(this: HTMLElement, tag: string, o: any = {}) {
	const el = document.createElement(tag);
	if (typeof o === "string") o = { cls: o };
	if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.join(" ") : o.cls;
	if (o.text !== undefined) el.textContent = String(o.text);
	if (o.attr) for (const [k, v] of Object.entries(o.attr)) el.setAttribute(k, String(v));
	if (o.type) (el as any).type = o.type;
	if (o.value !== undefined) (el as any).value = o.value;
	this.appendChild(el);
	return el;
}
proto.createEl = function (tag: string, o?: any) { return make.call(this, tag, o); };
proto.createDiv = function (o?: any) { return make.call(this, "div", o); };
proto.createSpan = function (o?: any) { return make.call(this, "span", o); };
proto.empty = function () { this.innerHTML = ""; };
proto.setText = function (t: string) { this.textContent = t; };
proto.addClass = function (...c: string[]) { this.classList.add(...c.join(" ").split(" ").filter(Boolean)); };
proto.removeClass = function (...c: string[]) { this.classList.remove(...c); };
proto.toggleClass = function (c: string, on: boolean) { this.classList.toggle(c, on); };
proto.hasClass = function (c: string) { return this.classList.contains(c); };
proto.isShown = function () { return !!this.offsetParent; };
proto.setAttr = function (k: string, v: string) { this.setAttribute(k, v); };
proto.getAttr = function (k: string) { return this.getAttribute(k); };
Object.defineProperty(Node.prototype, "win", { get() { return window; } });
Object.defineProperty(Node.prototype, "doc", { get() { return document; } });
(window as any).activeDocument = document;

const SVG_NS = "http://www.w3.org/2000/svg";
export function setIcon(el: HTMLElement, name: string) {
	const svg = document.createElementNS(SVG_NS, "svg");
	const attrs = { class: `svg-icon lucide-${name}`, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" };
	for (const [key, value] of Object.entries(attrs)) svg.setAttribute(key, value);
	if (!ICONS[name]) console.warn(`No icon ${name} in the preview`);
	for (const [tag, parts] of ICONS[name] ?? []) {
		const part = document.createElementNS(SVG_NS, tag);
		for (const [key, value] of Object.entries(parts)) part.setAttribute(key, value);
		svg.append(part);
	}
	el.replaceChildren(svg);
}

export const Platform = { isMobile: false, isDesktopApp: true, isIosApp: false };
export function normalizePath(p: string) { return p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/|\/$/g, ""); }
export class Events {
	private handlers = new Map<string, Function[]>();
	on(name: string, fn: Function) { const list = this.handlers.get(name) ?? []; list.push(fn); this.handlers.set(name, list); return { name, fn }; }
	trigger(name: string, ...args: unknown[]) { for (const fn of this.handlers.get(name) ?? []) fn(...args); }
}
export class FuzzySuggestModal<T> { modalEl = document.createElement("div"); constructor(public app: any) {} setPlaceholder() {} open() {} }
export class Setting { constructor(_el: HTMLElement) {} }
export class Notice { constructor(m: string) { console.log("Notice:", m); } }
export class TFile {
	basename: string; extension = "md";
	constructor(public path = "") { this.basename = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, ""); }
}
export class Menu {
	private static shown?: Menu;
	private items: any[] = [];
	private el?: HTMLElement;
	private listening?: AbortController;
	addItem(cb: (i: any) => void) {
		const i: any = { title: "", checked: false, click: () => {} };
		i.setTitle = (t: string) => ((i.title = t), i);
		i.setIcon = () => i;
		i.setChecked = (c: boolean) => ((i.checked = c), i);
		i.onClick = (f: () => void) => ((i.click = f), i);
		cb(i);
		this.items.push(i);
		return this;
	}
	addSeparator() { this.items.push(null); return this; }
	showAtMouseEvent(e: MouseEvent) {
		Menu.shown?.hide();
		Menu.shown = this;
		const el = (this.el = document.createElement("div"));
		el.className = "mock-menu";
		el.style.cssText = `position:fixed;left:${e.clientX}px;top:${e.clientY}px;z-index:99;background:#fff;border:1px solid #ddd;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.15);padding:4px;font-size:13px;min-width:220px`;
		for (const item of this.items) {
			if (!item) { el.appendChild(document.createElement("hr")).style.cssText = "border:none;border-top:1px solid #eee;margin:4px 0"; continue; }
			const row = el.appendChild(document.createElement("div"));
			row.textContent = (item.checked ? "✓  " : "    ") + item.title;
			row.style.cssText = "padding:5px 10px;border-radius:5px;cursor:pointer;white-space:pre";
			row.onpointerenter = () => (row.style.background = "#f0f0f0");
			row.onpointerleave = () => (row.style.background = "");
			row.onclick = () => { this.hide(); item.click(); };
		}
		document.body.appendChild(el);
		el.style.left = `${Math.max(0, Math.min(e.clientX, window.innerWidth - el.offsetWidth - 4))}px`;
		el.style.top = `${Math.max(0, Math.min(e.clientY, window.innerHeight - el.offsetHeight - 4))}px`;

		// As in Obsidian, a press beside it, a right-click or Esc closes it. The click that opened it doesn't count.
		const { signal } = (this.listening = new AbortController());
		setTimeout(() => {
			if (signal.aborted) return;
			const outside = (event: Event) => el.contains(event.target as Node) || this.hide();
			window.addEventListener("mousedown", outside, { capture: true, signal });
			window.addEventListener("click", outside, { capture: true, signal });
			window.addEventListener("contextmenu", () => this.hide(), { capture: true, signal });
			window.addEventListener("keydown", (event) => {
				if (event.key !== "Escape") return;
				event.stopImmediatePropagation();
				this.hide();
			}, { capture: true, signal });
		});
	}
	hide() {
		this.listening?.abort();
		this.el?.remove();
		if (Menu.shown === this) Menu.shown = undefined;
		return this;
	}
}
export class Scope {
	private keys: [string, (e: KeyboardEvent) => unknown][] = [];
	constructor(_parent?: Scope) {}
	register(_modifiers: string[], key: string, fn: (e: KeyboardEvent) => unknown) { this.keys.push([key, fn]); }
	handle(e: KeyboardEvent) { for (const [key, fn] of this.keys) if (key === e.key && fn(e) === false) e.preventDefault(); }
}
export class ItemView {
	scope: Scope | null = null;
	contentEl = document.createElement("div");
	app: any;
	constructor(public leaf: any) {
		this.app = leaf.app;
		this.contentEl.className = "view-content";
		// An open box or menu takes the keys instead, as in Obsidian.
		window.addEventListener("keydown", (e) => { if (!document.querySelector(".modal-container, .mock-menu")) this.scope?.handle(e); }, true);
	}
	onResize() {}
	addAction() { return document.createElement("button"); }
	register(_: unknown) {}
	registerEvent() {}
	registerInterval(id: number) { return id; }
	registerDomEvent(el: EventTarget, type: string, callback: (event: any) => void) { el.addEventListener(type, callback); }
	getState() { return {}; }
	async setState() {}
}
export class Modal {
	containerEl = document.createElement("div");
	bgEl = document.createElement("div");
	modalEl = document.createElement("div");
	contentEl = document.createElement("div");
	titleEl = document.createElement("div");
	constructor(public app: any) {
		this.containerEl.className = "modal-container";
		this.modalEl.className = "modal";
		this.bgEl.className = "modal-bg";
		this.contentEl.className = "modal-content";
		this.titleEl.className = "modal-title";
		// Same parts as Obsidian's own dialog, with its × and clickable background.
		const header = document.createElement("div");
		header.className = "modal-header";
		header.append(this.titleEl);
		const button = document.createElement("div");
		button.className = "modal-header-button clickable-icon";
		button.textContent = "×";
		button.addEventListener("click", () => this.close());
		this.bgEl.addEventListener("click", (e) => e.defaultPrevented || this.close());
		this.modalEl.append(button, header, this.contentEl);
		this.containerEl.append(this.bgEl, this.modalEl);
	}
	private isOpen = false;
	open() {
		this.isOpen = true;
		document.getElementById("stage")!.append(this.containerEl);
		this.containerEl.addEventListener("keydown", (e) => e.key === "Escape" && this.close());
		(this as any).onOpen();
	}
	close() {
		if (!this.isOpen) return;
		this.isOpen = false;
		this.containerEl.remove();
		(this as any).onClose();
	}
}
export class WorkspaceLeaf {}

export class PluginSettingTab { constructor(public app: any, public plugin: any) {} }
export class App {}
