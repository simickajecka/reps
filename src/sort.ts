import type { TaskRef } from "./tasks/store";

// Sorting the inbox gives every task without a day one, or moves it to the Later note.

/** The note for tasks that can wait. It's next to the inbox note. */
export function laterNote(inboxPath: string): string {
	return `${inboxPath.slice(0, inboxPath.lastIndexOf("/") + 1)}Later.md`;
}

/** A note's open tasks that have no day yet, oldest first. Subtasks go with the task they're under, and tasks in a callout stay there. */
export function unsorted(refs: TaskRef[], path: string): TaskRef[] {
	return refs
		.filter((ref) => ref.path === path && isOpen(ref) && !dayOf(ref) && !/^[\s>]/.test(ref.raw))
		.sort((a, b) => a.line - b.line);
}

/** How many open tasks each day has. */
export function dayLoads(refs: TaskRef[]): Map<string, number> {
	const loads = new Map<string, number>();
	for (const ref of refs) {
		const day = dayOf(ref);
		if (day && isOpen(ref)) loads.set(day, (loads.get(day) ?? 0) + 1);
	}
	return loads;
}

export function loadLabel(tasks: number): string {
	if (!tasks) return "Nothing yet";
	return tasks === 1 ? "1 task" : `${tasks} tasks`;
}

function dayOf({ task }: TaskRef): string | undefined {
	return task.scheduled ?? task.due;
}

function isOpen({ task }: TaskRef): boolean {
	return !["x", "X", "-"].includes(task.status);
}
