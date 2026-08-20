import { Copy01Icon, Refresh04Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { UIMessage } from "@tanstack/ai-react";
import { fetchServerSentEvents, useChat } from "@tanstack/ai-react";
import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { toast } from "sonner";
import { Streamdown } from "streamdown";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "#/components/ui/collapsible.tsx";
import { ScrollArea } from "#/components/ui/scroll-area.tsx";
import { Spinner } from "#/components/ui/spinner.tsx";
import type { StoredChat } from "#/lib/chats.ts";
import { planQueryKey } from "#/lib/plan.ts";

/** Known agent tools → human labels (fallback: raw name). */
const TOOL_LABELS: Record<string, string> = {
	move_task: "Перенос",
	add_task: "Добавление",
	remove_task: "Удаление",
	set_dependency: "Зависимость",
	reassign: "Исполнитель",
	set_progress: "Прогресс",
	get_plan: "Чтение плана",
};

/**
 * One chat thread (remounts per chat via key): AG-UI SSE via useChat +
 * fetchServerSentEvents('/api/chat'), history hydrated from the store,
 * every TOOL_CALL chunk invalidates the plan query → the Gantt re-renders
 * live while the agent works (ADR-0004 "instant edits").
 */
export function ChatThread({
	chat,
	onMessages,
}: {
	chat: StoredChat;
	onMessages: (messages: UIMessage[]) => void;
}) {
	const queryClient = useQueryClient();
	const bottomRef = React.useRef<HTMLDivElement | null>(null);

	const { messages, sendMessage, isLoading, error, stop, reload } = useChat({
		connection: fetchServerSentEvents("/api/chat"),
		initialMessages: chat.messages,
		onChunk: (chunk) => {
			// TOOL_CALL_* covers START/ARGS/END/RESULT — the RESULT carries the
			// moment an edit actually applied; refresh on all of them so the
			// Gantt re-renders live while the agent works (ADR-0004).
			if (chunk.type.includes("TOOL_CALL")) {
				void queryClient.invalidateQueries({ queryKey: planQueryKey });
			}
		},
	});

	React.useEffect(() => {
		onMessages(messages);
	}, [messages, onMessages]);

	React.useEffect(() => {
		bottomRef.current?.scrollIntoView({ block: "end" });
	}, [messages]);

	// Run timing: wall clock of the current/last agent run, shown in the
	// "Ход работы" summary (live while streaming, frozen at completion).
	const [now, setNow] = React.useState(() => Date.now());
	const runStartRef = React.useRef<number | null>(null);
	const [lastRunMs, setLastRunMs] = React.useState<number | null>(null);

	React.useEffect(() => {
		if (!isLoading) {
			if (runStartRef.current !== null) {
				setLastRunMs(Date.now() - runStartRef.current);
				runStartRef.current = null;
			}
			return;
		}
		if (runStartRef.current === null) runStartRef.current = Date.now();
		const timer = window.setInterval(() => setNow(Date.now()), 200);
		return () => window.clearInterval(timer);
	}, [isLoading]);

	const liveDurationMs =
		isLoading && runStartRef.current !== null
			? now - runStartRef.current
			: null;

	// AG-UI runs may append a trailing empty assistant message — target the
	// last message that actually carries content for actions/duration.
	const lastContentIndex = findLastContentIndex(messages);

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<ScrollArea className="min-h-0 flex-1">
				<div className="space-y-2 px-3 py-2">
					{messages.length === 0 && (
						<p className="mt-6 text-center text-xs/relaxed text-muted-foreground">
							Опишите правку плана — например: «перенеси задачу T-2 на 3 дня
							вперёд» или «добави задачу "Ревью" после T-4»
						</p>
					)}
					{messages.map((message, index) => (
						<MessageBubble
							key={message.id}
							message={message}
							isLastAssistant={
								message.role === "assistant" && index === lastContentIndex
							}
							isLoading={isLoading}
							durationMs={
								message.role === "assistant" && index === lastContentIndex
									? (liveDurationMs ?? lastRunMs)
									: null
							}
							onCopy={() => void copyMessage(message)}
							onRegenerate={() => void reload()}
						/>
					))}
					{isLoading && (
						<div className="me-auto flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-2">
							<span className="size-1.5 animate-pulse rounded-full bg-foreground/60" />
							<span
								className="size-1.5 animate-pulse rounded-full bg-foreground/60"
								style={{ animationDelay: "150ms" }}
							/>
							<span
								className="size-1.5 animate-pulse rounded-full bg-foreground/60"
								style={{ animationDelay: "300ms" }}
							/>
						</div>
					)}
					<div ref={bottomRef} />
				</div>
			</ScrollArea>

			{error !== undefined && error !== null && (
				<p className="px-3 pb-1 text-xs text-destructive">
					Ошибка: {error.message}
				</p>
			)}

			<ChatInput
				isLoading={isLoading}
				onSend={(text) => sendMessage(text)}
				onStop={() => stop()}
			/>
		</div>
	);
}

function MessageBubble({
	message,
	isLastAssistant = false,
	isLoading = false,
	durationMs = null,
	onCopy,
	onRegenerate,
}: {
	message: UIMessage;
	isLastAssistant?: boolean;
	isLoading?: boolean;
	durationMs?: number | null;
	onCopy: () => void;
	onRegenerate: () => void;
}) {
	const isUser = message.role === "user";
	const isStreaming = isLoading && isLastAssistant;

	// Process block: open at first render, fully manual afterwards.
	const [open, setOpen] = React.useState(true);

	if (isUser) {
		return (
			<div className="ms-auto max-w-[92%] rounded-lg bg-primary px-2.5 py-1.5 text-xs/relaxed text-primary-foreground">
				{message.parts.map((part, index) =>
					part.type === "text" && part.content !== "" ? (
						<p key={index}>{part.content}</p>
					) : null,
				)}
			</div>
		);
	}

	// Assistant: the whole "work process" (thinking + tool calls, in stream
	// order) lives in ONE collapsible block; the final text renders after it.
	const processParts = message.parts.filter(
		(part) =>
			(part.type === "thinking" && part.content !== "") ||
			part.type === "tool-call",
	);
	const textParts = message.parts.filter(
		(part): part is Extract<typeof part, { type: "text" }> =>
			part.type === "text" && part.content !== "",
	);
	const hasText = textParts.length > 0;

	return (
		<div className="group/msg me-auto w-full max-w-[92%] space-y-1.5">
			{processParts.length > 0 && (
				<Collapsible open={open} onOpenChange={setOpen}>
					<CollapsibleTrigger className="cursor-pointer text-[0.6875rem] text-muted-foreground select-none">
						{isStreaming ? (
							<span className="inline-flex items-center gap-1.5">
								<Spinner className="size-3" />
								Работаю… {formatDuration(durationMs)}
							</span>
						) : (
							`Ход работы · ${processParts.length}${
								durationMs !== null ? ` · ${formatDuration(durationMs)}` : ""
							}`
						)}
					</CollapsibleTrigger>
					<CollapsibleContent className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">
						<div className="mt-1 space-y-1 border-s border-border/60 ps-2">
							{processParts.map((part, index) => {
								if (part.type === "thinking" && part.content !== "") {
									return (
										<pre
											key={index}
											className="max-h-40 overflow-y-auto rounded-md bg-muted text-muted-foreground p-2 font-mono text-[0.6875rem] whitespace-pre-wrap [scrollbar-width:thin]"
										>
											{part.content}
										</pre>
									);
								}
								if (part.type === "tool-call") {
									return <ToolCallCard key={part.id ?? index} part={part} />;
								}
								return null;
							})}
						</div>
					</CollapsibleContent>
				</Collapsible>
			)}

			{hasText && (
				<div className="px-0.5 py-1 text-foreground">
					{textParts.map((part) => (
						<Streamdown
							key={part.content.slice(0, 16)}
							className="text-xs/relaxed [&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_li]:my-0.5 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_pre]:my-1.5 [&_table]:my-1.5 [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_th]:px-2 [&_th]:py-1 [&_th]:text-start [&_td]:px-2 [&_td]:py-1"
						>
							{part.content}
						</Streamdown>
					))}
				</div>
			)}

			{isLastAssistant && !isLoading && (
				<div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover/msg:opacity-100 focus-within:opacity-100">
					<button
						type="button"
						aria-label="Скопировать текст"
						title="Скопировать текст"
						onClick={onCopy}
						className="rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
					>
						<HugeiconsIcon
							icon={Copy01Icon}
							strokeWidth={2}
							className="size-3"
						/>
					</button>
					<button
						type="button"
						aria-label="Перегенерировать"
						title="Перегенерировать"
						onClick={onRegenerate}
						className="rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
					>
						<HugeiconsIcon
							icon={Refresh04Icon}
							strokeWidth={2}
							className="size-3"
						/>
					</button>
				</div>
			)}
		</div>
	);
}

/** "3.2 с" / "1 мин 12 с". */
function formatDuration(ms: number | null): string {
	if (ms === null) return "";
	const seconds = ms / 1000;
	if (seconds < 60) return `${seconds.toFixed(1)} с`;
	const minutes = Math.floor(seconds / 60);
	const rest = Math.round(seconds % 60);
	return `${minutes} мин ${rest} с`;
}

/** Index of the last message with any visible content; -1 if none. */
function findLastContentIndex(messages: UIMessage[]): number {
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const hasContent = messages[index].parts.some(
			(part) =>
				(part.type === "text" && part.content !== "") ||
				part.type === "tool-call" ||
				(part.type === "thinking" && part.content !== ""),
		);
		if (hasContent) return index;
	}
	return -1;
}

/** Plain-text of a message (text parts joined) for clipboard copy. */
function messageText(message: UIMessage): string {
	return message.parts
		.filter(
			(part): part is Extract<typeof part, { type: "text" }> =>
				part.type === "text",
		)
		.map((part) => part.content)
		.join("\n\n");
}

async function copyMessage(message: UIMessage): Promise<void> {
	const text = messageText(message);
	if (text === "") return;
	try {
		await navigator.clipboard.writeText(text);
		toast.success("Скопировано");
	} catch {
		toast.error("Не удалось скопировать");
	}
}

/** Compact tool-call status card: spinner → ✓/✗, label + subject. */
function ToolCallCard({
	part,
}: {
	part: {
		id?: string;
		name: string;
		input?: unknown;
		state: string;
	};
}) {
	const label = TOOL_LABELS[part.name] ?? part.name;
	const subject = toolSubject(part.input);
	const done = part.state === "complete";
	const failed = part.state === "error";

	return (
		<div className="mt-1 flex items-center gap-1.5 px-0.5 font-mono text-[0.6875rem]">
			{done ? (
				<span className="text-emerald-600 dark:text-emerald-400">✓</span>
			) : failed ? (
				<span className="text-destructive">✗</span>
			) : (
				<Spinner className="size-3 text-muted-foreground" />
			)}
			<span className="text-foreground">{label}</span>
			{subject !== null && (
				<span className="truncate text-muted-foreground">· {subject}</span>
			)}
		</div>
	);
}

/** Best-effort human subject from known tool args (task id / name). */
function toolSubject(input: unknown): string | null {
	if (typeof input !== "object" || input === null) return null;
	const args = input as Record<string, unknown>;
	if (typeof args.task_id === "string") return args.task_id;
	if (typeof args.name === "string" && args.name !== "") {
		return args.name.length > 24 ? `${args.name.slice(0, 24)}…` : args.name;
	}
	return null;
}

function ChatInput({
	isLoading,
	onSend,
	onStop,
}: {
	isLoading: boolean;
	onSend: (text: string) => void;
	onStop: () => void;
}) {
	const [value, setValue] = React.useState("");
	const submit = () => {
		const text = value.trim();
		if (text === "" || isLoading) return;
		onSend(text);
		setValue("");
	};
	return (
		<div className="flex items-center gap-1.5 border-t p-2">
			<input
				value={value}
				onChange={(event) => setValue(event.target.value)}
				onKeyDown={(event) => {
					if (event.key === "Enter" && !event.shiftKey) {
						event.preventDefault();
						submit();
					}
				}}
				placeholder="Правка плана…"
				className="h-8 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2 text-xs outline-none focus-visible:border-ring"
			/>
			{isLoading ? (
				<button
					type="button"
					onClick={onStop}
					className="h-7 shrink-0 rounded-md border px-2 text-xs hover:bg-muted"
				>
					Стоп
				</button>
			) : (
				<button
					type="button"
					onClick={submit}
					disabled={value.trim() === ""}
					className="h-7 shrink-0 rounded-md bg-primary px-2 text-xs text-primary-foreground disabled:opacity-50"
				>
					Отправить
				</button>
			)}
		</div>
	);
}
