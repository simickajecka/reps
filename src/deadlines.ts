import { daysBetween } from "./dates";
import type { TaskLine } from "./tasks/line";
import type { TaskRef } from "./tasks/store";

// A deadline (📅) is separate from the day a task is planned for (⏳). The
// planner brings a deadline up when it gets close, wherever the task is planned.

/** How many days ahead a deadline counts as close. */
export const SOON_DAYS = 7;

/** "now" is today or tomorrow. */
export type Urgency = "late" | "now" | "soon";

/** How close an open task's deadline is, if it's close at all. */
export function urgency(task: TaskLine, today: string): Urgency | undefined {
	if (!task.due || ["x", "X", "-"].includes(task.status)) return undefined;
	const days = daysBetween(today, task.due);
	if (days < 0) return "late";
	if (days <= 1) return "now";
	return days <= SOON_DAYS ? "soon" : undefined;
}

/** "Due today", "3 days left" or "1 day late". */
export function dueLabel(due: string, today: string): string {
	const days = daysBetween(today, due);
	if (days === 0) return "Due today";
	if (days === 1) return "Due tomorrow";
	const count = Math.abs(days);
	return `${count} ${count === 1 ? "day" : "days"} ${days < 0 ? "late" : "left"}`;
}

/** Tasks with a close deadline, the closest first. Those left from earlier days are listed as overdue instead. */
export function closeDeadlines(refs: TaskRef[], today: string): TaskRef[] {
	return refs
		.filter(({ task }) => urgency(task, today) && (task.scheduled ?? task.due ?? "") >= today)
		.sort((a, b) => (a.task.due ?? "").localeCompare(b.task.due ?? "") || a.task.text.localeCompare(b.task.text));
}

/** Puts tasks with a close deadline first, the closest at the top. */
export function byDeadline(a: TaskLine, b: TaskLine, today: string): number {
	const key = (task: TaskLine) => (urgency(task, today) && task.due) || "9999";
	return key(a).localeCompare(key(b));
}
