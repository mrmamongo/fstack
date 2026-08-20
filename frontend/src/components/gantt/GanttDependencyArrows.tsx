import * as React from "react";

import type { Task } from "#/lib/plan.ts";

/** Elbow stub length and arrowhead size, px. */
const STUB = 10;
const ARROW = 5;

interface DependencyEdge {
	id: string;
	fromId: string;
	toId: string;
	violation: boolean;
	d: string;
}

interface AnchorPoint {
	x: number;
	y: number;
}

/**
 * Dependency arrows overlay (fstack-36c): Manhattan (elbow) routes from the
 * end of each predecessor bar to the start of each dependent bar. Measures
 * live DOM bars ([data-gantt-row-id] → [data-slot=gantt-bar]) inside the
 * timeline pane, so scroll/zoom/scale changes are covered by scroll +
 * mutation + resize listeners (rAF-throttled recompute).
 */
export function GanttDependencyArrows({ tasks }: { tasks: Task[] }) {
	const wrapperRef = React.useRef<HTMLDivElement | null>(null);
	const [edges, setEdges] = React.useState<DependencyEdge[]>([]);

	React.useEffect(() => {
		const wrapper = wrapperRef.current;
		if (wrapper === null) return;

		const measure = () => {
			// the overlay div is a sibling of <GanttView>; bars live in the
			// shared parent (the relative wrapper), not inside the overlay
			const scope = wrapper.parentElement;
			if (scope === null) return;
			const byId = new Map(tasks.map((task) => [task.id, task] as const));
			const next: DependencyEdge[] = [];

			for (const task of tasks) {
				for (const depId of task.dependencies) {
					const predecessor = byId.get(depId);
					if (predecessor === undefined) continue;
					const from = barAnchor(scope, wrapper, depId, "end");
					const to = barAnchor(scope, wrapper, task.id, "start");
					if (from === null || to === null) continue;
					next.push({
						id: `${depId}->${task.id}`,
						fromId: depId,
						toId: task.id,
						violation: task.start < predecessor.end,
						d: manhattan(from, to),
					});
				}
			}
			setEdges(next);
		};

		let raf = 0;
		const schedule = () => {
			if (raf !== 0) return;
			raf = window.requestAnimationFrame(() => {
				raf = 0;
				measure();
			});
		};

		// initial paint waits for the gantt layout
		const initial = window.setTimeout(schedule, 60);

		// bars reposition on: timeline scroll (native), zoom/scale (style
		// mutations), container resize — observe the shared scope, not the overlay
		const scope = wrapper.parentElement ?? wrapper;
		const scrollTargets = new Set<Element>();
		for (const bar of scope.querySelectorAll("[data-slot=gantt-bar]")) {
			const viewport = bar.closest("[data-slot=scroll-area-viewport]");
			if (viewport !== null) scrollTargets.add(viewport);
		}
		for (const viewport of scrollTargets) {
			viewport.addEventListener("scroll", schedule, { passive: true });
		}
		const observer = new MutationObserver(schedule);
		observer.observe(scope, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ["style", "class", "data-scale"],
		});
		const resizeObserver = new ResizeObserver(schedule);
		resizeObserver.observe(wrapper);

		return () => {
			window.clearTimeout(initial);
			if (raf !== 0) window.cancelAnimationFrame(raf);
			for (const viewport of scrollTargets) {
				viewport.removeEventListener("scroll", schedule);
			}
			observer.disconnect();
			resizeObserver.disconnect();
		};
	}, [tasks]);

	return (
		<div
			ref={wrapperRef}
			aria-hidden
			className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
		>
			<svg className="size-full">
				<defs>
					<marker
						id="gantt-dep-arrow"
						viewBox="0 0 10 10"
						refX="9"
						refY="5"
						markerWidth="6"
						markerHeight="6"
						orient="auto-start-reverse"
					>
						<path d="M 0 1 L 9 5 L 0 9 z" className="fill-border" />
					</marker>
					<marker
						id="gantt-dep-arrow-violation"
						viewBox="0 0 10 10"
						refX="9"
						refY="5"
						markerWidth="6"
						markerHeight="6"
						orient="auto-start-reverse"
					>
						<path d="M 0 1 L 9 5 L 0 9 z" className="fill-destructive" />
					</marker>
				</defs>
				{edges.map((edge) => (
					<path
						key={edge.id}
						d={edge.d}
						fill="none"
						strokeWidth={1.5}
						className={
							edge.violation
								? "stroke-destructive/80"
								: "stroke-border stroke-[1.5]"
						}
						strokeDasharray={edge.violation ? "4 3" : undefined}
						markerEnd={
							edge.violation
								? "url(#gantt-dep-arrow-violation)"
								: "url(#gantt-dep-arrow)"
						}
					>
						<title>
							{edge.fromId} → {edge.toId}
							{edge.violation ? " (начало раньше конца предшественника)" : ""}
						</title>
					</path>
				))}
			</svg>
		</div>
	);
}

/** Bar edge anchor in overlay coordinates; null when the bar is not rendered. */
function barAnchor(
	scope: Element,
	overlay: HTMLElement,
	taskId: string,
	side: "start" | "end",
): AnchorPoint | null {
	const bar = scope.querySelector(
		`[data-gantt-row-id="${CSS.escape(taskId)}"] [data-slot=gantt-bar]`,
	);
	if (bar === null || !(bar instanceof HTMLElement)) return null;
	const barRect = bar.getBoundingClientRect();
	const origin = overlay.getBoundingClientRect();
	return {
		x: (side === "end" ? barRect.right : barRect.left) - origin.left,
		y: barRect.top + barRect.height / 2 - origin.top,
	};
}

/** Manhattan elbow: stub out, vertical, run in; routes around when overlapping. */
function manhattan(from: AnchorPoint, to: AnchorPoint): string {
	const ahead = to.x - (from.x + STUB);
	if (ahead >= ARROW) {
		// simple elbow: out → vertical → into the target start
		return `M ${from.x} ${from.y} H ${from.x + STUB} V ${to.y} H ${to.x - ARROW}`;
	}
	// target starts before/at the predecessor end: drop BELOW the source row,
	// run left underneath, then rise/drop into the target start from underneath
	const below = from.y + 18;
	return [
		`M ${from.x} ${from.y}`,
		`H ${from.x + STUB}`,
		`V ${below}`,
		`H ${to.x - STUB}`,
		`V ${to.y}`,
		`H ${to.x - ARROW}`,
	].join(" ");
}
