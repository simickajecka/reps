import { App, Modal } from "obsidian";
import { PRIORITY_EMOJI, type ParsedTask, parseTask } from "./parser";

export class QuickAddModal extends Modal {
	private inputEl!: HTMLInputElement;
	private previewEl!: HTMLElement;
	private errorEl!: HTMLElement;

	constructor(
		app: App,
		private readonly initialText: string,
		private readonly defaultDate: string | undefined,
		private readonly onSubmit: (text: string) => Promise<void>,
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("reps-modal");
		this.titleEl.setText("Add task");

		this.inputEl = this.contentEl.createEl("input", {
			type: "text",
			cls: "reps-input",
			attr: {
				placeholder: "read paper tomorrow !high #learn",
				enterkeyhint: "done",
				autocapitalize: "off",
			},
		});
		this.inputEl.value = this.initialText;

		this.errorEl = this.contentEl.createDiv({ cls: "reps-error" });
		this.previewEl = this.contentEl.createDiv({ cls: "reps-preview" });

		const actions = this.contentEl.createDiv({ cls: "reps-actions" });
		actions
			.createEl("button", { text: "Add", cls: "mod-cta" })
			.addEventListener("click", () => void this.submit());

		this.inputEl.addEventListener("input", () => {
			this.errorEl.setText("");
			this.renderPreview();
		});
		this.inputEl.addEventListener("keydown", (event) => {
			if (event.key === "Enter" && !event.isComposing) {
				event.preventDefault();
				void this.submit();
			}
		});

		this.renderPreview();
		this.inputEl.focus();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private async submit(): Promise<void> {
		const text = this.inputEl.value.trim();
		if (!parseTask(text).description) {
			this.errorEl.setText("Type a task first.");
			this.inputEl.focus();
			return;
		}
		await this.onSubmit(text);
		this.close();
	}

	private renderPreview(): void {
		this.previewEl.empty();
		const task = parseTask(this.inputEl.value);
		if (this.defaultDate && !task.scheduled && !task.due) task.scheduled = this.defaultDate;
		for (const chip of describe(task)) {
			this.previewEl.createSpan({ cls: "reps-chip", text: chip });
		}
	}
}

function describe(task: ParsedTask): string[] {
	const chips: string[] = [];
	if (task.scheduled) chips.push(`⏳ ${formatDay(task.scheduled)}`);
	if (task.due) chips.push(`📅 due ${formatDay(task.due)}`);
	if (task.priority) chips.push(`${PRIORITY_EMOJI[task.priority]} ${task.priority}`);
	chips.push(...task.tags);
	return chips;
}

function formatDay(isoDate: string): string {
	const [year, month, day] = isoDate.split("-").map(Number);
	return new Date(year, month - 1, day).toLocaleDateString(undefined, {
		weekday: "short",
		day: "numeric",
		month: "short",
	});
}
