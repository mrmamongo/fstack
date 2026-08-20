import type {
	GanttEvent,
	GanttResource,
	GanttScale,
} from "#/components/reui/gantt/gantt-types.tsx";

import type { Task } from "#/lib/plan.ts";

/** Status → bar color (token var or hex; feeds --gantt-event-color). */
const STATUS_COLORS: Record<Task["status"], string> = {
	todo: "var(--color-muted-foreground)",
	in_progress: "var(--color-primary)",
	done: "#2f6a4a",
	blocked: "var(--color-destructive)",
};

/** "YYYY-MM-DD" → local-midnight Date (avoids UTC off-by-one in display). */
export function parseLocalDate(iso: string): Date {
	const [year, month, day] = iso.split("-").map(Number);
	return new Date(year, month - 1, day);
}

/** Date → "YYYY-MM-DD" in local zone. */
export function toIsoDate(date: Date): string {
	const year = date.getFullYear();
	const month = `${date.getMonth() + 1}`.padStart(2, "0");
	const day = `${date.getDate()}`.padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/** Whole-day difference (calendar days, end inclusive → +1 for duration). */
export function durationDays(task: Pick<Task, "start" | "end">): number {
	const msPerDay = 86_400_000;
	const startUtc = Date.UTC(
		parseLocalDate(task.start).getFullYear(),
		parseLocalDate(task.start).getMonth(),
		parseLocalDate(task.start).getDate(),
	);
	const endUtc = Date.UTC(
		parseLocalDate(task.end).getFullYear(),
		parseLocalDate(task.end).getMonth(),
		parseLocalDate(task.end).getDate(),
	);
	return Math.round((endUtc - startUtc) / msPerDay) + 1;
}

/** Task → gantt bar (one schedule per task row, day-granular). */
export function taskToGanttEvent(task: Task): GanttEvent<Task> {
	return {
		id: task.id,
		title: task.name,
		start: parseLocalDate(task.start),
		// backend end is inclusive; gantt end is exclusive → +1 day
		end: addDays(parseLocalDate(task.end), 1),
		allDay: true,
		progress: task.progress,
		color: STATUS_COLORS[task.status],
		resourceId: task.id,
		readOnly: false,
		data: task,
	};
}

/** Task → tree row (flat in v0: no hierarchy in the plan schema yet). */
export function taskToGanttResource(task: Task): GanttResource {
	return {
		id: task.id,
		title: task.name,
		scheduleMode: "single",
	};
}

export function addDays(date: Date, days: number): Date {
	const next = new Date(date);
	next.setDate(next.getDate() + days);
	return next;
}

/** Opening composition: anchor at the earliest task, scale by total span. */
export function pickInitialView(tasks: Task[]): {
	date: Date;
	scale: GanttScale;
} {
	if (tasks.length === 0) {
		return { date: new Date(), scale: "month" };
	}
	const starts = tasks.map((task) => parseLocalDate(task.start).getTime());
	const minStart = new Date(Math.min(...starts));
	const spanDays = Math.max(
		...tasks.map((task) => durationDays(task) + dayOffset(minStart, task)),
	);
	const scale: GanttScale =
		spanDays > 90 ? "quarter" : spanDays > 35 ? "month" : "week";
	return { date: minStart, scale };
}

function dayOffset(anchor: Date, task: Pick<Task, "start">): number {
	const msPerDay = 86_400_000;
	return Math.round(
		(parseLocalDate(task.start).getTime() - anchor.getTime()) / msPerDay,
	);
}
