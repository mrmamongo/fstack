import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Chat-enabled probe, executed on the frontend server (createServerFn →
 * RPC stub on the client): proxies GET {API_BASE_URL}/api/chat to the
 * FastAPI backend.
 * Grace mode: ANY failure (backend down, timeout, non-200, bad body)
 * resolves to false — the probe never throws (ADR-0005).
 * Env is read inside the handler: the body is stripped from client builds.
 */
const chatEnabledSchema = z.object({ enabled: z.boolean() });

export const getChatEnabled = createServerFn({ method: "GET" }).handler(
	async (): Promise<boolean> => {
		const baseUrl = process.env.API_BASE_URL ?? "http://localhost:8000";
		try {
			const response = await fetch(`${baseUrl}/api/chat`, {
				headers: { accept: "application/json" },
				signal: AbortSignal.timeout(2_000),
			});
			if (!response.ok) return false;
			const payload: unknown = await response.json();
			const parsed = chatEnabledSchema.safeParse(payload);
			return parsed.success ? parsed.data.enabled : false;
		} catch {
			// network error / timeout / invalid JSON → grace mode
			return false;
		}
	},
);
