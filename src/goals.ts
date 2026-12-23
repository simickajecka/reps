import { fromISODate } from "./dates";
import { type FocusRecord, formatMinutes, recordTags } from "./focus/log";
import type { TaskLine } from "./tasks/line";
import type { TaskRef } from "./tasks/store";

// The goals of a year are ordinary tasks in one note per year, each with a tag and a deadline:
//   - [ ] Valuation model in use #work 📅 2027-03-31
// Tasks and focus time with the same tag count as work on the goal.

const YEARS_FOLDER = "Years";
const YEAR_NOTE_RE = new RegExp(`^${YEARS_FOLDER}/(\\d{4})\\.md$`);
/** Open goals per year. The point is to choose. */
export const MAX_GOALS = 3;

/** The parts of a goal you write. */
export interface Goal {
	text: string;
	tag: string;
	deadline: string;
}

/** What was done for a goal in the days shown. */
export interface GoalWork {
	tasks: number;
	done: number;
	minutes: number;
}

export function yearNote(year: string): string {
	return `${YEARS_FOLDER}/${year}.md`;
}

/** The year a note holds the goals of, if it does. */
export function goalYear(path: string): string | undefined {
	return YEAR_NOTE_RE.exec(path)?.[1];
}

export function isDone(task: TaskLine): boolean {
	return task.status === "x" || task.status === "X";
}

/** A year's goals, done ones too, by deadline. */
export function goalsOf(refs: TaskRef[], year: string): TaskRef[] {
	return refs
		.filter((ref) => goalYear(ref.path) === year && ref.task.status !== "-")
		.sort((a, b) => deadline(a.task).localeCompare(deadline(b.task)));
}

/** The goals to work on in a year. With none left, it's time for the next year's. */
export function currentGoals(refs: TaskRef[], year: string): TaskRef[] {
	const open = (of: string) => goalsOf(refs, of).filter((goal) => !isDone(goal.task));
	const own = open(year);
	return own.length ? own : open(String(Number(year) + 1));
}

function deadline(task: TaskLine): string {
	return task.due ?? task.scheduled ?? "";
}

/** `taskTag` is on every task, so it says nothing about the goal. */
export function readGoal(task: TaskLine, taskTag = ""): Goal {
	const tag = task.tags.find((each) => !sameTag(each, taskTag)) ?? "";
	const words = task.text.split(" ").filter((word) => !sameTag(word, tag) && !sameTag(word, taskTag));
	return { text: words.join(" "), tag, deadline: deadline(task) };
}

/** "work" and "# work" become "#work". */
export function cleanTag(typed: string): string {
	const name = typed.replace(/#/g, "").trim().replace(/\s+/g, "-");
	return name && `#${name}`;
}

export function workOn(goal: Goal, days: string[], refs: TaskRef[], records: FocusRecord[]): GoalWork {
	const work: GoalWork = { tasks: 0, done: 0, minutes: 0 };
	if (!goal.tag) return work;
	for (const { path, task } of refs) {
		const day = task.scheduled ?? task.due;
		if (!day || !days.includes(day) || task.status === "-" || goalYear(path)) continue;
		if (!task.tags.some((tag) => sameTag(tag, goal.tag))) continue;
		work.tasks += 1;
		if (isDone(task)) work.done += 1;
	}
	for (const record of records) {
		if (days.includes(record.date) && recordTags(record).some((tag) => sameTag(tag, goal.tag))) {
			work.minutes += record.minutes;
		}
	}
	return work;
}

/** "1 of 3 tasks done, 50m focus", or nothing if there's no work. */
export function workLabel({ tasks, done, minutes }: GoalWork): string {
	const parts: string[] = [];
	const noun = tasks === 1 ? "task" : "tasks";
	if (tasks) parts.push(done ? `${done} of ${tasks} ${noun} done` : `${tasks} ${noun}`);
	if (minutes) parts.push(`${formatMinutes(minutes)} focus`);
	return parts.join(", ");
}

/** "12 weeks left", or days when it gets close. */
export function timeLeft(from: string, to: string): string {
	// Rounded, because a day with a clock change isn't 24 hours.
	const days = Math.round((fromISODate(to).getTime() - fromISODate(from).getTime()) / 86_400_000);
	const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
	if (days < 0) return `${count(-days, "day")} late`;
	if (days === 0) return "Last day";
	return days < 15 ? `${count(days, "day")} left` : `${count(Math.floor(days / 7), "week")} left`;
}

function sameTag(a: string, b: string): boolean {
	return a.toLowerCase() === b.trim().toLowerCase();
}
