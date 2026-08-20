import * as React from "react";

/**
 * Desktop breakpoint for the app shell split (ADR-0005 says < lg → Sheet).
 * use-mobile.ts (768px / md) is too narrow for the Gantt+chat split.
 * SSR-safe: server snapshot is `false` (mobile layout), re-render after mount.
 */
const DESKTOP_BREAKPOINT = 1024;

function subscribe(onChange: () => void): () => void {
	const mediaQueryList = window.matchMedia(
		`(min-width: ${DESKTOP_BREAKPOINT}px)`,
	);
	mediaQueryList.addEventListener("change", onChange);
	return () => mediaQueryList.removeEventListener("change", onChange);
}

export function useIsDesktop(): boolean {
	return React.useSyncExternalStore(
		subscribe,
		() => window.matchMedia(`(min-width: ${DESKTOP_BREAKPOINT}px)`).matches,
		() => false,
	);
}
