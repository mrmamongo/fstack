import * as React from "react";

/**
 * Layout state of the app shell (ADR-0005).
 * Persisted in localStorage under a versioned key: mismatch/corruption → reset.
 */
const STORAGE_KEY = "fstack.layout.v1";

export interface LayoutState {
	/** chat panel collapsed (desktop) → only the bubble is visible */
	collapsed: boolean;
	/** chat panel width in percent of the split container */
	size: number;
}

export const DEFAULT_LAYOUT: LayoutState = { collapsed: false, size: 30 };

const MIN_SIZE = 20;
const MAX_SIZE = 50;

export function clampChatSize(size: number): number {
	return Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(size)));
}

function isLayoutState(value: unknown): value is LayoutState {
	if (typeof value !== "object" || value === null) return false;
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.collapsed === "boolean" &&
		typeof candidate.size === "number" &&
		Number.isFinite(candidate.size)
	);
}

function readStoredLayout(): LayoutState {
	if (typeof window === "undefined") return DEFAULT_LAYOUT;
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (raw === null) return DEFAULT_LAYOUT;
		const parsed: unknown = JSON.parse(raw);
		if (!isLayoutState(parsed)) return DEFAULT_LAYOUT;
		return { collapsed: parsed.collapsed, size: clampChatSize(parsed.size) };
	} catch {
		return DEFAULT_LAYOUT;
	}
}

function persist(state: LayoutState): void {
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
	} catch {
		// storage unavailable (private mode/quota) — layout just won't persist
	}
}

let state: LayoutState = DEFAULT_LAYOUT;
const listeners = new Set<() => void>();

function emit(): void {
	for (const listener of listeners) listener();
}

function setState(next: LayoutState): void {
	state = next;
	persist(state);
	emit();
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function getSnapshot(): LayoutState {
	return state;
}

if (typeof window !== "undefined") {
	// hydrate from storage once on the client; sync across tabs
	state = readStoredLayout();
	window.addEventListener("storage", (event) => {
		if (event.key !== STORAGE_KEY) return;
		state = readStoredLayout();
		emit();
	});
}

export function useLayoutState(): LayoutState {
	return React.useSyncExternalStore(
		subscribe,
		getSnapshot,
		() => DEFAULT_LAYOUT,
	);
}

export function useLayoutActions() {
	return {
		setCollapsed(collapsed: boolean): void {
			setState({ ...state, collapsed });
		},
		toggleCollapsed(): void {
			setState({ ...state, collapsed: !state.collapsed });
		},
		setSize(size: number): void {
			const clamped = clampChatSize(size);
			if (clamped === state.size) return;
			setState({ ...state, size: clamped });
		},
	};
}
