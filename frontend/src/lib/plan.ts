import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { z } from "zod";

/**
 * Plan domain types mirroring backend/app/application/schemas.py (ADR-0001:
 * the JSON wire shape is the boundary contract; duplication accepted for MVP).
 */
export const taskStatusSchema = z.enum([
	"todo",
	"in_progress",
	"done",
	"blocked",
]);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

export const taskSchema = z.object({
	id: z.string().min(1),
	name: z.string(),
	description: z.string().default(""),
	assignee: z.string().nullable(),
	/** ISO date (YYYY-MM-DD) */
	start: z.string(),
	/** ISO date (YYYY-MM-DD), inclusive per backend semantics */
	end: z.string(),
	progress: z.number().int().min(0).max(100),
	status: taskStatusSchema,
	dependencies: z.array(z.string()),
	priority: z.number().int(),
	notes: z.string().default(""),
});
export type Task = z.infer<typeof taskSchema>;

export const planSchema = z.object({ tasks: z.array(taskSchema) });
export type Plan = z.infer<typeof planSchema>;

export const planQueryKey = ["plan"] as const;

/** Partial update body for PATCH /api/plan/tasks/{id} (unset fields stay). */
export type TaskPatch = Partial<Omit<Task, "id">>;

/**
 * Plan fetch, executed on the frontend server (createServerFn RPC — no CORS,
 * works in dev and prod builds). Env is read inside the handler so the body
 * is stripped from client bundles.
 */
export const getPlan = createServerFn({ method: "GET" }).handler(
	async (): Promise<Plan> => {
		const baseUrl = process.env.API_BASE_URL ?? "http://localhost:8000";
		const response = await fetch(`${baseUrl}/api/plan`, {
			headers: { accept: "application/json" },
			signal: AbortSignal.timeout(4_000),
		});
		if (!response.ok) {
			throw new Error(`План недоступен: HTTP ${response.status}`);
		}
		const payload: unknown = await response.json();
		return planSchema.parse(payload);
	},
);

async function parseError(response: Response): Promise<string> {
	try {
		const body: unknown = await response.json();
		if (
			typeof body === "object" &&
			body !== null &&
			"error" in body &&
			typeof body.error === "object" &&
			body.error !== null &&
			"message" in body.error
		) {
			const detail = body.error as { message: unknown };
			if (typeof detail.message === "string") return detail.message;
		}
	} catch {
		// fall through to the generic message
	}
	return `HTTP ${response.status}`;
}

/** PATCH /api/plan/tasks/{id} — inline edits from the task modal. */
export const updateTask = createServerFn({ method: "POST" })
	.validator((patch: { taskId: string } & TaskPatch) => patch)
	.handler(async ({ data }): Promise<Task> => {
		const baseUrl = process.env.API_BASE_URL ?? "http://localhost:8000";
		const { taskId, ...body } = data;
		const response = await fetch(`${baseUrl}/api/plan/tasks/${taskId}`, {
			method: "PATCH",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(4_000),
		});
		if (!response.ok) {
			throw new Error(await parseError(response));
		}
		const payload: unknown = await response.json();
		return taskSchema.parse(payload);
	});

/** POST /api/plan/tasks — drag-create draft. */
export const createTask = createServerFn({ method: "POST" })
	.validator((draft: TaskPatch & { name?: string }) => draft)
	.handler(async ({ data }): Promise<Task> => {
		const baseUrl = process.env.API_BASE_URL ?? "http://localhost:8000";
		const response = await fetch(`${baseUrl}/api/plan/tasks`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(data),
			signal: AbortSignal.timeout(4_000),
		});
		if (!response.ok) {
			throw new Error(await parseError(response));
		}
		const payload: unknown = await response.json();
		return taskSchema.parse(payload);
	});

/** DELETE /api/plan/tasks/{id} — dangling dependency edges drop server-side. */
export const deleteTask = createServerFn({ method: "POST" })
	.validator((input: { taskId: string }) => input)
	.handler(async ({ data }): Promise<null> => {
		const baseUrl = process.env.API_BASE_URL ?? "http://localhost:8000";
		const response = await fetch(`${baseUrl}/api/plan/tasks/${data.taskId}`, {
			method: "DELETE",
			signal: AbortSignal.timeout(4_000),
		});
		if (!response.ok && response.status !== 204) {
			throw new Error(await parseError(response));
		}
		return null;
	});

/** Client-side Excel import via the nitro proxy route (multipart, replace). */
export async function importPlanFile(file: File): Promise<Plan> {
	const form = new FormData();
	form.append("file", file, file.name);
	const response = await fetch("/api/plan/import", {
		method: "POST",
		body: form,
	});
	const payload: unknown = await response.json().catch(() => null);
	if (!response.ok) {
		const message =
			typeof payload === "object" &&
			payload !== null &&
			"error" in payload &&
			typeof payload.error === "object" &&
			payload.error !== null &&
			"message" in payload.error
				? String(payload.error.message)
				: `HTTP ${response.status}`;
		throw new Error(message);
	}
	return planSchema.parse(payload);
}

/** Excel export: navigate to the nitro proxy route (attachment download). */
export function exportPlanDownload(): void {
	const anchor = document.createElement("a");
	anchor.href = "/api/plan/export";
	anchor.download = "plan.xlsx";
	document.body.append(anchor);
	anchor.click();
	anchor.remove();
}

export function usePlan() {
	return useQuery({
		queryKey: planQueryKey,
		queryFn: () => getPlan(),
		retry: 1,
		staleTime: 5_000,
	});
}

/**
 * Live-plan mutations (fstack-d2n): optimistic cache update, server PATCH/POST,
 * rollback + toast on failure, query invalidation on success.
 */
export function useTaskMutations() {
	const queryClient = useQueryClient();

	const applyCachePatch = (taskId: string, patch: Partial<Task>) => {
		queryClient.setQueryData<Plan>(planQueryKey, (plan) => {
			if (!plan) return plan;
			return {
				tasks: plan.tasks.map((task) =>
					task.id === taskId ? { ...task, ...patch } : task,
				),
			};
		});
	};

	const saveTask = async (taskId: string, patch: TaskPatch) => {
		const previous = queryClient.getQueryData<Plan>(planQueryKey);
		applyCachePatch(taskId, patch);
		try {
			const saved = await updateTask({ data: { taskId, ...patch } });
			applyCachePatch(taskId, saved);
			return saved;
		} catch (error) {
			queryClient.setQueryData<Plan>(planQueryKey, previous);
			toast.error("Не сохранено", {
				description: error instanceof Error ? error.message : undefined,
			});
			return null;
		}
	};

	const addTask = async (draft: TaskPatch & { name?: string }) => {
		try {
			const created = await createTask({ data: draft });
			queryClient.setQueryData<Plan>(planQueryKey, (plan) => {
				if (!plan) return { tasks: [created] };
				return { tasks: [...plan.tasks, created] };
			});
			return created;
		} catch (error) {
			toast.error("Задача не создана", {
				description: error instanceof Error ? error.message : undefined,
			});
			return null;
		}
	};

	const removeTask = async (taskId: string) => {
		const previous = queryClient.getQueryData<Plan>(planQueryKey);
		queryClient.setQueryData<Plan>(planQueryKey, (plan) => {
			if (!plan) return plan;
			return { tasks: plan.tasks.filter((task) => task.id !== taskId) };
		});
		try {
			await deleteTask({ data: { taskId } });
			return true;
		} catch (error) {
			queryClient.setQueryData<Plan>(planQueryKey, previous);
			toast.error("Не удалено", {
				description: error instanceof Error ? error.message : undefined,
			});
			return false;
		}
	};

	const importPlan = async (file: File) => {
		try {
			const plan = await importPlanFile(file);
			// Don't setQueryData the raw import response (file/row order) — that
			// would bypass the plan's canonical ORDER BY and desync the Gantt from
			// a normal load. Refetch via getPlan so the cache always holds the same
			// sorted order the rest of the app sees.
			await queryClient.invalidateQueries({ queryKey: planQueryKey });
			toast.success("План импортирован", {
				description: `${plan.tasks.length} задач из ${file.name}`,
			});
		} catch (error) {
			toast.error("Импорт не удался", {
				description: error instanceof Error ? error.message : undefined,
			});
		}
	};

	return { saveTask, addTask, removeTask, importPlan };
}
