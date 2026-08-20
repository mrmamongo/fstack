import type { UIMessage } from "@tanstack/ai-react";
import * as React from "react";

/**
 * Multi-chat store (ADR-0003 / mvp-plan §7): tabs in localStorage, versioned
 * keys, capped at 20 chats (oldest pruned by updatedAt). The plan is NOT
 * stored here — its single source of truth is the backend SQLite.
 */
const CHATS_KEY = "fstack.chats.v1";
const ACTIVE_KEY = "fstack.chats.active.v1";
const MAX_CHATS = 20;
const TITLE_MAX = 40;

export interface StoredChat {
	/** threadId for AG-UI runs */
	id: string;
	title: string;
	messages: UIMessage[];
	createdAt: number;
	updatedAt: number;
}

interface PersistedShape {
	v: 1;
	chats: StoredChat[];
}

function isStoredChat(value: unknown): value is StoredChat {
	if (typeof value !== "object" || value === null) return false;
	const chat = value as Record<string, unknown>;
	return (
		typeof chat.id === "string" &&
		typeof chat.title === "string" &&
		Array.isArray(chat.messages)
	);
}

const DEFAULT_TITLE = "Новый чат";

function readAll(): StoredChat[] {
	if (typeof window === "undefined") return [];
	try {
		const raw = window.localStorage.getItem(CHATS_KEY);
		if (raw === null) return [];
		const parsed: unknown = JSON.parse(raw);
		if (
			typeof parsed !== "object" ||
			parsed === null ||
			(parsed as PersistedShape).v !== 1 ||
			!Array.isArray((parsed as PersistedShape).chats)
		) {
			return [];
		}
		return (parsed as PersistedShape).chats.filter(isStoredChat);
	} catch {
		return [];
	}
}

function persist(chats: StoredChat[]): void {
	try {
		const capped = [...chats]
			.sort((a, b) => b.updatedAt - a.updatedAt)
			.slice(0, MAX_CHATS);
		window.localStorage.setItem(
			CHATS_KEY,
			JSON.stringify({ v: 1, chats: capped } satisfies PersistedShape),
		);
	} catch {
		// storage unavailable — chats just won't persist
	}
}

function readActiveId(chats: StoredChat[]): string | null {
	if (typeof window === "undefined") return null;
	const stored = window.localStorage.getItem(ACTIVE_KEY);
	return stored !== null && chats.some((chat) => chat.id === stored)
		? stored
		: null;
}

let state: StoredChat[] = [];
let activeId: string | null = null;
const listeners = new Set<() => void>();

function emit(): void {
	for (const listener of listeners) listener();
}

function setState(next: StoredChat[], nextActive: string | null): void {
	state = next;
	activeId = nextActive;
	persist(next);
	try {
		window.localStorage.setItem(ACTIVE_KEY, nextActive ?? "");
	} catch {
		// ignore
	}
	emit();
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

if (typeof window !== "undefined") {
	state = readAll();
	activeId = readActiveId(state);
	window.addEventListener("storage", (event) => {
		if (event.key !== CHATS_KEY && event.key !== ACTIVE_KEY) return;
		state = readAll();
		activeId = readActiveId(state);
		emit();
	});
}

export function makeTitle(text: string): string {
	const trimmed = text.trim().replace(/\s+/g, " ");
	return `${trimmed.slice(0, TITLE_MAX)}${trimmed.length > TITLE_MAX ? "…" : ""}`;
}

export function newChatId(): string {
	return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useChatsStore(): {
	chats: StoredChat[];
	activeId: string | null;
	createChat: () => string;
	removeChat: (id: string) => void;
	selectChat: (id: string) => void;
	renameChat: (id: string, title: string) => void;
	saveMessages: (id: string, messages: UIMessage[]) => void;
} {
	const chats = React.useSyncExternalStore(
		subscribe,
		() => state,
		() => state,
	);
	const snapshotActive = React.useSyncExternalStore(
		subscribe,
		() => activeId,
		() => null,
	);

	return {
		chats,
		activeId: snapshotActive,
		createChat: () => {
			const chat: StoredChat = {
				id: newChatId(),
				title: DEFAULT_TITLE,
				messages: [],
				createdAt: Date.now(),
				updatedAt: Date.now(),
			};
			setState([chat, ...state], chat.id);
			return chat.id;
		},
		removeChat: (id) => {
			const next = state.filter((chat) => chat.id !== id);
			const nextActive = activeId === id ? (next[0]?.id ?? null) : activeId;
			setState(next, nextActive);
		},
		selectChat: (id) => {
			if (state.some((chat) => chat.id === id)) {
				setState(state, id);
			}
		},
		renameChat: (id, title) => {
			const trimmed = title.trim().replace(/\s+/g, " ");
			if (trimmed === "") return;
			setState(
				state.map((chat) =>
					chat.id === id
						? { ...chat, title: makeTitle(trimmed), updatedAt: Date.now() }
						: chat,
				),
				activeId,
			);
		},
		saveMessages: (id, messages) => {
			const target = state.find((chat) => chat.id === id);
			if (target === undefined) return;
			const firstUser = messages.find((message) => message.role === "user");
			// Auto-title: fires while the title is still the default — covers
			// first save AND rehydration cases where the store caught up late.
			const title =
				target.title === DEFAULT_TITLE && firstUser !== undefined
					? makeTitle(
							firstUser.parts
								.filter((part) => part.type === "text")
								.map((part) => part.content)
								.join(" "),
						)
					: target.title;
			// Parts grow during streaming while the message count stays the
			// same — compare content, not length, or the final save is dropped.
			const contentChanged =
				JSON.stringify(messages) !== JSON.stringify(target.messages);
			if (title === target.title && !contentChanged) {
				return;
			}
			setState(
				state.map((chat) =>
					chat.id === id
						? { ...chat, messages, title, updatedAt: Date.now() }
						: chat,
				),
				activeId,
			);
		},
	};
}
