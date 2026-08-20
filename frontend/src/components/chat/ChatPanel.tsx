import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { UIMessage } from "@tanstack/ai-react";
import * as React from "react";

import { ChatThread } from "#/components/chat/ChatThread.tsx";
import { useChatsStore } from "#/lib/chats.ts";

/**
 * Chat panel (fstack-bd9, ADR-0003): multi-chat tabs on top (× deletes, +
 * creates), one thread below. Host-agnostic — fills its slot both in the
 * docked resizable panel (desktop) and the mobile Sheet (ADR-0005).
 * Deleting a chat never touches the plan (SQLite on the backend).
 */
export function ChatPanel() {
	const {
		chats,
		activeId,
		createChat,
		removeChat,
		selectChat,
		renameChat,
		saveMessages,
	} = useChatsStore();
	const [renamingId, setRenamingId] = React.useState<string | null>(null);

	const active = chats.find((chat) => chat.id === activeId) ?? null;

	// No chat yet → create the first one eagerly (stable per mount).
	React.useEffect(() => {
		if (chats.length === 0) createChat();
	}, [chats.length, createChat]);

	const onMessages = React.useCallback(
		(messages: UIMessage[]) => {
			if (active !== null) saveMessages(active.id, messages);
		},
		[active, saveMessages],
	);

	return (
		<div className="flex h-full min-h-0 flex-col bg-background/70">
			<div className="flex items-center gap-1 overflow-x-auto border-b px-2 py-1.5">
				{chats.map((chat) => (
					<span
						key={chat.id}
						className={`group/tab flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-1 text-xs ${
							chat.id === activeId
								? "bg-muted text-foreground"
								: "text-muted-foreground hover:bg-muted/50"
						}`}
					>
						{renamingId === chat.id ? (
							<input
								autoFocus
								defaultValue={chat.title}
								aria-label="Название чата"
								className="w-28 rounded-sm border border-ring bg-background px-1 outline-none"
								onBlur={(event) => {
									renameChat(chat.id, event.target.value);
									setRenamingId(null);
								}}
								onKeyDown={(event) => {
									if (event.key === "Enter") {
										renameChat(chat.id, event.currentTarget.value);
										setRenamingId(null);
									}
									if (event.key === "Escape") setRenamingId(null);
								}}
							/>
						) : (
							<button
								type="button"
								className="max-w-28 truncate"
								onClick={() => selectChat(chat.id)}
								onDoubleClick={() => setRenamingId(chat.id)}
								title={`${chat.title} (двойной клик — переименовать)`}
							>
								{chat.title}
							</button>
						)}
						<button
							type="button"
							aria-label={`Удалить чат «${chat.title}»`}
							className="opacity-0 transition-opacity group-hover/tab:opacity-100 focus-visible:opacity-100"
							onClick={() => removeChat(chat.id)}
						>
							<HugeiconsIcon
								icon={Cancel01Icon}
								strokeWidth={2}
								className="size-3"
							/>
						</button>
					</span>
				))}
				<button
					type="button"
					aria-label="Новый чат"
					title="Новый чат"
					className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
					onClick={() => createChat()}
				>
					<HugeiconsIcon
						icon={Add01Icon}
						strokeWidth={2}
						className="size-3.5"
					/>
				</button>
			</div>

			{active !== null ? (
				<ChatThread key={active.id} chat={active} onMessages={onMessages} />
			) : (
				<div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
					Создайте чат «+»
				</div>
			)}
		</div>
	);
}
