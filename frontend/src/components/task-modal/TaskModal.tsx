import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import * as React from "react";
import { durationDays, toIsoDate } from "#/components/gantt/plan-mapping.ts";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "#/components/ui/alert-dialog.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select.tsx";
import { Slider } from "#/components/ui/slider.tsx";
import { Textarea } from "#/components/ui/textarea.tsx";
import type { Task, TaskPatch, TaskStatus } from "#/lib/plan.ts";

const STATUS_LABELS: Record<TaskStatus, string> = {
	todo: "К выполнению",
	in_progress: "В работе",
	done: "Готово",
	blocked: "Заблокировано",
};

const STATUS_OPTIONS = Object.entries(STATUS_LABELS) as Array<
	[TaskStatus, string]
>;

const PRIORITY_LABELS: Record<number, string> = {
	1: "1 — низший",
	2: "2 — низкий",
	3: "3 — обычный",
	4: "4 — высокий",
	5: "5 — критичный",
};

/**
 * Task detail modal (fstack-d2n, ADR-0003 §9.3 extended set): every field
 * inline-editable, saved via PATCH on blur/change (unset fields stay).
 */
export function TaskModal({
	task,
	allTasks,
	open,
	onOpenChange,
	onSave,
	onDelete,
	onCreate,
	mode = "edit",
}: {
	task: Task | null;
	allTasks: Task[];
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onSave: (taskId: string, patch: TaskPatch) => void;
	onDelete: (taskId: string) => void;
	onCreate: (draft: TaskPatch) => void;
	/** "create": edits a local draft, nothing persists until onCreate. */
	mode?: "edit" | "create";
}) {
	const [draft, setDraft] = React.useState<Task | null>(task);
	React.useEffect(() => setDraft(task), [task]);

	if (draft === null) return null;

	const patch = (part: Partial<Task>) => setDraft({ ...draft, ...part });

	const saveField = (part: Partial<Task>) => {
		const next = { ...draft, ...part };
		setDraft(next);
		if (mode === "edit") {
			const changed = diff(task, next);
			if (Object.keys(changed).length > 0) onSave(draft.id, changed);
		}
	};

	const depOptions = allTasks.filter((item) => item.id !== draft.id);
	const toggleDep = (depId: string) => {
		const deps = draft.dependencies.includes(depId)
			? draft.dependencies.filter((d) => d !== depId)
			: [...draft.dependencies, depId];
		saveField({ dependencies: deps });
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle className="font-heading">
						<Input
							value={draft.name}
							onChange={(e) => patch({ name: e.target.value })}
							onBlur={(e) => saveField({ name: e.target.value })}
							placeholder="Название задачи…"
							className="h-8 border-transparent bg-transparent px-1 text-sm"
							aria-label="Название задачи"
						/>
					</DialogTitle>
					<DialogDescription>
						{mode === "create"
							? `Новая задача · ${draft.start} → ${draft.end} · ${durationDays(draft)} дн.`
							: `${draft.id} · ${draft.assignee ?? "без исполнителя"}`}
					</DialogDescription>
				</DialogHeader>

				<div className="grid grid-cols-2 gap-3">
					<Field label="Исполнитель">
						<Input
							defaultValue={draft.assignee ?? ""}
							placeholder="—"
							onBlur={(e) =>
								saveField({
									assignee: e.target.value.trim() || null,
								})
							}
						/>
					</Field>
					<Field label="Статус">
						<Select
							value={draft.status}
							onValueChange={(value) =>
								saveField({ status: value as TaskStatus })
							}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{STATUS_OPTIONS.map(([value, label]) => (
									<SelectItem key={value} value={value}>
										{label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</Field>
					<Field label="Начало">
						<Input
							type="date"
							value={toIsoDateLocal(draft.start)}
							onChange={(e) =>
								e.target.value && saveField({ start: e.target.value })
							}
						/>
					</Field>
					<Field label="Окончание">
						<Input
							type="date"
							value={toIsoDateLocal(draft.end)}
							onChange={(e) =>
								e.target.value && saveField({ end: e.target.value })
							}
						/>
					</Field>
				</div>

				<Field label={`Прогресс — ${draft.progress}%`}>
					<Slider
						value={[draft.progress]}
						min={0}
						max={100}
						step={5}
						onValueChange={([value]) => patch({ progress: value })}
						onValueCommit={([value]) => saveField({ progress: value })}
					/>
				</Field>

				<Field label="Приоритет">
					<Select
						value={`${draft.priority}`}
						onValueChange={(value) => saveField({ priority: Number(value) })}
					>
						<SelectTrigger className="w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{[1, 2, 3, 4, 5].map((p) => (
								<SelectItem key={p} value={`${p}`}>
									{PRIORITY_LABELS[p]}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</Field>

				<Field label="Предшественники">
					<div className="flex flex-wrap gap-1">
						{depOptions.length === 0 && (
							<span className="text-muted-foreground">Нет других задач</span>
						)}
						{depOptions.map((item) => {
							const active = draft.dependencies.includes(item.id);
							return (
								<Button
									key={item.id}
									type="button"
									size="xs"
									variant={active ? "default" : "outline"}
									onClick={() => toggleDep(item.id)}
									title={item.name}
								>
									{item.id}
								</Button>
							);
						})}
					</div>
				</Field>

				<Field label="Описание">
					<Textarea
						defaultValue={draft.description}
						rows={2}
						onBlur={(e) => saveField({ description: e.target.value })}
					/>
				</Field>
				<Field label="Заметки (не экспортируются в Excel)">
					<Textarea
						defaultValue={draft.notes}
						rows={2}
						onBlur={(e) => saveField({ notes: e.target.value })}
					/>
				</Field>

				{mode === "create" ? (
					<div className="mt-1 flex justify-end gap-2 border-t pt-3">
						<Button
							variant="ghost"
							size="sm"
							onClick={() => onOpenChange(false)}
						>
							Отмена
						</Button>
						<Button
							size="sm"
							disabled={!draft.name.trim()}
							onClick={() => onCreate(draftToPatch(draft))}
						>
							Создать задачу
						</Button>
					</div>
				) : (
					<div className="mt-1 flex justify-end border-t pt-3">
						<AlertDialog>
							<AlertDialogTrigger asChild>
								<Button variant="destructive" size="sm">
									<HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
									Удалить задачу
								</Button>
							</AlertDialogTrigger>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle>Удалить «{task?.name}»?</AlertDialogTitle>
									<AlertDialogDescription>
										Задача исчезнет из плана. Зависимости других задач от неё
										будут сняты автоматически.
									</AlertDialogDescription>
								</AlertDialogHeader>
								<AlertDialogFooter>
									<AlertDialogCancel>Отмена</AlertDialogCancel>
									<AlertDialogAction onClick={() => onDelete(draft.id)}>
										Удалить
									</AlertDialogAction>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}

function Field({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<div className="flex flex-col gap-1.5">
			<Label className="text-muted-foreground">{label}</Label>
			{children}
		</div>
	);
}

function toIsoDateLocal(iso: string): string {
	return toIsoDate(new Date(`${iso}T00:00:00`));
}

/** Draft → create payload: the editable fields only (id is server-assigned). */
function draftToPatch(draft: Task): TaskPatch {
	return {
		name: draft.name.trim(),
		description: draft.description,
		assignee: draft.assignee,
		start: draft.start,
		end: draft.end,
		progress: draft.progress,
		status: draft.status,
		dependencies: draft.dependencies,
		priority: draft.priority,
		notes: draft.notes,
	};
}

function diff(base: Task | null, next: Task): TaskPatch {
	if (base === null) return {};
	const changed: TaskPatch = {};
	if (base.name !== next.name) changed.name = next.name;
	if (base.description !== next.description)
		changed.description = next.description;
	if (base.assignee !== next.assignee) changed.assignee = next.assignee;
	if (base.start !== next.start) changed.start = next.start;
	if (base.end !== next.end) changed.end = next.end;
	if (base.progress !== next.progress) changed.progress = next.progress;
	if (base.status !== next.status) changed.status = next.status;
	if (JSON.stringify(base.dependencies) !== JSON.stringify(next.dependencies))
		changed.dependencies = next.dependencies;
	if (base.priority !== next.priority) changed.priority = next.priority;
	if (base.notes !== next.notes) changed.notes = next.notes;
	return changed;
}
