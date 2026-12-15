// Positions timed tasks in a day column. Overlapping tasks share the width
// side by side; tasks that don't overlap anything use the full width.

export interface TimedItem {
	id: string;
	/** Minutes from midnight. */
	start: number;
	end: number;
}

export interface PlacedItem extends TimedItem {
	/** Zero-based lane within its group of overlapping items. */
	lane: number;
	/** Number of lanes in that group. */
	lanes: number;
}

export function layoutDay(items: TimedItem[]): PlacedItem[] {
	const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
	const placed: PlacedItem[] = [];

	let group: PlacedItem[] = [];
	let laneEnds: number[] = [];
	let groupEnd = -1;

	const closeGroup = () => {
		for (const item of group) item.lanes = laneEnds.length;
		group = [];
		laneEnds = [];
	};

	for (const item of sorted) {
		if (item.start >= groupEnd) {
			closeGroup();
			groupEnd = item.end;
		} else {
			groupEnd = Math.max(groupEnd, item.end);
		}
		let lane = laneEnds.findIndex((end) => end <= item.start);
		if (lane < 0) {
			lane = laneEnds.length;
			laneEnds.push(item.end);
		} else {
			laneEnds[lane] = item.end;
		}
		const entry: PlacedItem = { ...item, lane, lanes: 1 };
		group.push(entry);
		placed.push(entry);
	}
	closeGroup();
	return placed;
}

export function toMinutes(time: string): number {
	const [h, m] = time.split(":").map(Number);
	return h * 60 + m;
}

export function fromMinutes(minutes: number): string {
	const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
	const h = Math.floor(clamped / 60);
	const m = clamped % 60;
	return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function snap(minutes: number, step: number): number {
	return Math.round(minutes / step) * step;
}
