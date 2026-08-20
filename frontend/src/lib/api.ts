import { useQuery } from "@tanstack/react-query";

import { getChatEnabled } from "#/lib/chat-enabled.ts";

/**
 * Typed API client (start). The chat probe powers grace mode (ADR-0003/0005).
 * The request runs on the frontend server (createServerFn RPC — no client
 * round-trip; SSR renders with the resolved value).
 */
export const chatEnabledQueryKey = ["chat", "enabled"] as const;

export function useChatEnabled(): boolean {
	const query = useQuery({
		queryKey: chatEnabledQueryKey,
		queryFn: () => getChatEnabled(),
		retry: false,
		staleTime: 60_000,
		refetchOnWindowFocus: false,
	});
	return query.data ?? false;
}
