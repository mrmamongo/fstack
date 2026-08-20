import { createFileRoute } from "@tanstack/react-router";

/**
 * Excel import proxy: browser multipart → nitro → FastAPI (replace semantics).
 * Returns the backend's JSON (new plan or {"error": {...}}) as-is (fstack-s2s).
 */
const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:8000";

export const Route = createFileRoute("/api/plan/import")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				let upstreamBody: FormData;
				try {
					const form = await request.formData();
					const file = form.get("file");
					if (!(file instanceof File)) {
						return Response.json(
							{ error: { message: "файл не передан", code: "bad_request" } },
							{ status: 400 },
						);
					}
					upstreamBody = new FormData();
					upstreamBody.append("file", file, file.name);
				} catch {
					return Response.json(
						{ error: { message: "невалидный multipart", code: "bad_request" } },
						{ status: 400 },
					);
				}
				try {
					const response = await fetch(`${API_BASE_URL}/api/plan/import`, {
						method: "POST",
						body: upstreamBody,
						signal: AbortSignal.timeout(20_000),
					});
					const payload = await response.text();
					return new Response(payload, {
						status: response.status,
						headers: { "content-type": "application/json" },
					});
				} catch {
					return Response.json(
						{ error: { message: "бэкенд недоступен", code: "unavailable" } },
						{ status: 502 },
					);
				}
			},
		},
	},
});
