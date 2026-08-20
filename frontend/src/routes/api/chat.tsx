import { createFileRoute } from "@tanstack/react-router";

/**
 * AG-UI SSE proxy: browser POST (fetchServerSentEvents) → nitro → FastAPI
 * pydantic-ai AGUIAdapter. Body passes through untouched (AG-UI
 * RunAgentInput), the SSE stream streams back unbuffers; client aborts
 * propagate via request.signal (Stop button).
 */
const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:8000";

export const Route = createFileRoute("/api/chat")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				try {
					// Request bodies are small AG-UI JSON; buffering them keeps
					// fetch() typed (no duplex). The RESPONSE streams unbuffers.
					const body = await request.text();
					const upstream = await fetch(`${API_BASE_URL}/api/chat`, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "text/event-stream",
						},
						body,
						signal: request.signal,
					});
					if (!upstream.ok || upstream.body === null) {
						return new Response("chat upstream failed", {
							status: upstream.status === 503 ? 503 : 502,
						});
					}
					return new Response(upstream.body, {
						headers: {
							"content-type": "text/event-stream",
							"cache-control": "no-cache",
						},
					});
				} catch {
					return new Response("chat unavailable", { status: 502 });
				}
			},
		},
	},
});
