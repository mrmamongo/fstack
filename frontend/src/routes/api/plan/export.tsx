import { createFileRoute } from "@tanstack/react-router";

/**
 * Excel export proxy: browser → nitro → FastAPI. Streams the .xlsx with
 * Content-Disposition so the browser downloads it (bead fstack-s2s).
 */
const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:8000";
const XLSX_TYPE =
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const Route = createFileRoute("/api/plan/export")({
	server: {
		handlers: {
			GET: async () => {
				try {
					const response = await fetch(`${API_BASE_URL}/api/plan/export`, {
						signal: AbortSignal.timeout(15_000),
					});
					if (!response.ok || response.body === null) {
						return new Response("export upstream failed", { status: 502 });
					}
					return new Response(response.body, {
						headers: {
							"content-type": XLSX_TYPE,
							"content-disposition": 'attachment; filename="plan.xlsx"',
						},
					});
				} catch {
					return new Response("export unavailable", { status: 502 });
				}
			},
		},
	},
});
