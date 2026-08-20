import {
	Chart03Icon,
	Download04Icon,
	EllipsisIcon,
	Upload04Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import * as React from "react";
import { toast } from "sonner";
import { GanttDependencyArrows } from "#/components/gantt/GanttDependencyArrows.tsx";
import { ganttI18nRu, ganttLocaleRu } from "#/components/gantt/i18n-ru.ts";
import {
	addDays,
	durationDays,
	pickInitialView,
	taskToGanttEvent,
	taskToGanttResource,
	toIsoDate,
} from "#/components/gantt/plan-mapping.ts";
import type { GanttColumn } from "#/components/reui/gantt/gantt.tsx";
import { Gantt } from "#/components/reui/gantt/gantt.tsx";
import {
	GanttNav,
	GanttNavNext,
	GanttNavPrev,
	GanttNavToday,
	GanttScaleSwitcher,
	GanttTitle,
} from "#/components/reui/gantt/gantt-nav.tsx";
import type { GanttProposedUpdate } from "#/components/reui/gantt/gantt-types.tsx";
import { GanttView } from "#/components/reui/gantt/gantt-view.tsx";
import { TaskModal } from "#/components/task-modal/TaskModal.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "#/components/ui/empty.tsx";
import { Spinner } from "#/components/ui/spinner.tsx";
import { TooltipProvider } from "#/components/ui/tooltip.tsx";
import {
	exportPlanDownload,
	type Task,
	type TaskPatch,
	usePlan,
	useTaskMutations,
} from "#/lib/plan.ts";

export function GanttWorkspace() {
	const plan = usePlan();
	const { saveTask, addTask, removeTask, importPlan } = useTaskMutations();
	const [modalTaskId, setModalTaskId] = React.useState<string | null>(null);
	const [createDraft, setCreateDraft] = React.useState<Task | null>(null);
	const fileInputRef = React.useRef<HTMLInputElement | null>(null);

	const tasks = plan.data?.tasks ?? [];
	const modalTask =
		tasks.find((task) => task.id === modalTaskId && modalTaskId !== null) ??
		null;

	if (plan.isPending) {
		return (
			<div className="flex h-full items-center justify-center">
				<Spinner className="size-6" />
			</div>
		);
	}

	if (plan.isError || plan.data === undefined) {
		return (
			<Empty className="h-full rounded-none">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<HugeiconsIcon icon={Chart03Icon} strokeWidth={2} />
					</EmptyMedia>
					<EmptyTitle>План недоступен</EmptyTitle>
					<EmptyDescription>
						Бэкенд не ответил. Проверьте, что он запущен.
					</EmptyDescription>
				</EmptyHeader>
				<Button size="sm" onClick={() => plan.refetch()}>
					Повторить
				</Button>
			</Empty>
		);
	}

	const initial = pickInitialView(tasks);
	const events = tasks.map(taskToGanttEvent);
	const resources = tasks.map(taskToGanttResource);

	return (
		<div className="flex h-full min-h-0 flex-col bg-background/60">
			<Gantt
				events={events}
				resources={resources}
				locale={ganttLocaleRu}
				weekStartsOn={1}
				i18n={ganttI18nRu}
				defaultDate={initial.date}
				defaultScale={initial.scale}
				initialCenter="anchor"
				nowIndicator
				offDays
				zoomControl
				wheelZoom
				dragCreate
				displayScheduleHint
				displayCreateTaskHint
				columns={buildColumns(tasks)}
				interactions={{ drag: true, resize: true, selectSlot: true }}
				onEventClick={(occurrence) => {
					const task = occurrence.event.data;
					if (task !== undefined) setModalTaskId(task.id);
				}}
				onEventUpdate={(update) => applyUpdate(update, saveTask)}
				onSelectSlot={(slot) =>
					setCreateDraft(draftFromRange(slot.start, slot.end))
				}
				onCreateTask={() => {
					const today = new Date();
					setCreateDraft(draftFromRange(today, addDays(today, 1)));
				}}
				className="min-h-0 flex-1"
			>
				<GanttNav>
					<TooltipProvider delayDuration={600} skipDelayDuration={300}>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label="Excel импорт и экспорт"
									title="Excel импорт и экспорт"
								>
									<HugeiconsIcon icon={EllipsisIcon} strokeWidth={2} />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="start">
								<DropdownMenuItem
									onSelect={() => fileInputRef.current?.click()}
								>
									<HugeiconsIcon icon={Upload04Icon} strokeWidth={2} />
									Импорт Excel…
								</DropdownMenuItem>
								<DropdownMenuItem onSelect={() => exportPlanDownload()}>
									<HugeiconsIcon icon={Download04Icon} strokeWidth={2} />
									Экспорт .xlsx
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
						<GanttNavToday />
						<GanttScaleSwitcher />
						<div className="flex items-center">
							<GanttNavPrev />
							<GanttNavNext />
						</div>
						<GanttTitle />
						<div className="grow" />
					</TooltipProvider>
					<input
						ref={fileInputRef}
						type="file"
						accept=".xlsx"
						className="hidden"
						onChange={(event) => {
							const file = event.target.files?.[0];
							event.target.value = "";
							if (file) void importPlan(file);
						}}
					/>
				</GanttNav>
				<div className="relative flex min-h-0 flex-1">
					<GanttView className="min-h-0 flex-1" />
					<GanttDependencyArrows tasks={tasks} />
				</div>
			</Gantt>

			<TaskModal
				task={createDraft ?? modalTask}
				mode={createDraft !== null ? "create" : "edit"}
				allTasks={tasks}
				open={createDraft !== null || modalTask !== null}
				onOpenChange={(open) => {
					if (!open) {
						setModalTaskId(null);
						setCreateDraft(null);
					}
				}}
				onSave={(taskId, patch) => void saveTask(taskId, patch)}
				onDelete={async (taskId) => {
					setModalTaskId(null);
					await removeTask(taskId);
				}}
				onCreate={(patch) => {
					void (async () => {
						const created = await addTask(patch);
						if (created !== null) {
							setCreateDraft(null);
							toast.success("Задача создана", {
								description: `${created.id} · ${created.name}`,
							});
						}
					})();
				}}
			/>
		</div>
	);
}

function buildColumns(tasks: Task[]): GanttColumn[] {
	const byId = new Map(tasks.map((task) => [task.id, task] as const));
	return [
		{
			id: "assignee",
			title: "Исполнитель",
			width: 120,
			render: (ctx) => byId.get(ctx.resource.id)?.assignee ?? "—",
		},
		{
			id: "duration",
			title: "Длит.",
			width: 72,
			align: "end",
			render: (ctx) => {
				const task = byId.get(ctx.resource.id);
				return task ? `${durationDays(task)} дн.` : null;
			},
		},
		{
			id: "progress",
			title: "%",
			width: 64,
			align: "end",
			render: (ctx) => byId.get(ctx.resource.id)?.progress ?? null,
		},
	];
}

function applyUpdate(
	update: GanttProposedUpdate<Task>,
	save: (taskId: string, patch: TaskPatch) => Promise<unknown>,
): boolean {
	const task = update.event.data;
	if (task === undefined) return false;
	// gantt end is exclusive; backend end is inclusive → -1 day
	void save(task.id, {
		start: toIsoDate(update.start),
		end: toIsoDate(addDays(update.end, -1)),
	});
	toast.info("Задача перемещена");
	return true;
}

/**
 * Local draft for the create flow: the gantt slot supplies the dates, nothing
 * hits the API until the modal's "Создать задачу" (mode="create").
 * `end` is exclusive in gantt semantics; the draft stores inclusive ISO dates.
 */
function draftFromRange(start: Date, endExclusive: Date): Task {
	return {
		id: "draft",
		name: "",
		description: "",
		assignee: null,
		start: toIsoDate(start),
		end: toIsoDate(addDays(endExclusive, -1)),
		progress: 0,
		status: "todo",
		dependencies: [],
		priority: 3,
		notes: "",
	};
}
