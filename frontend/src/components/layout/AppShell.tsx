import { ArrowRightToLineIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import * as React from "react";

import { Button } from "#/components/ui/button.tsx";
import {
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
} from "#/components/ui/resizable.tsx";
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet.tsx";
import { Toaster } from "#/components/ui/sonner.tsx";
import { useChatEnabled } from "#/lib/api.ts";
import { useLayoutActions, useLayoutState } from "#/lib/layout.ts";

import { ChatBubble } from "./ChatBubble.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";
import { useIsDesktop } from "./use-desktop.ts";

/** ADR-0005: chat pane pixel bounds; react-resizable-panels v4 reads numbers as px. */
const MIN_CHAT_PX = 320;
/** Upper bound as a share of the split container (user request: up to 50%). */
const MAX_CHAT_PERCENT = "50";

/**
 * The app frame (ADR-0005): frameless full-viewport split, no header/sidebar.
 * Features fill slots (`gantt`, `chat`) and never position themselves.
 * Overlays (task modal → Dialog, toasts → Sonner, mobile chat → Sheet)
 * are mounted at shell level.
 */
export function AppShell({
	gantt,
	chat,
}: {
	gantt: React.ReactNode;
	chat: React.ReactNode;
}) {
	const chatEnabled = useChatEnabled();
	const layout = useLayoutState();
	const { setCollapsed, setSize } = useLayoutActions();
	const isDesktop = useIsDesktop();
	const [sheetOpen, setSheetOpen] = React.useState(false);

	const chatDocked = chatEnabled && isDesktop && !layout.collapsed;
	const bubbleVisible = chatEnabled && !chatDocked;

	return (
		<div className="relative flex h-svh w-full overflow-hidden">
			{/* fstack-d2n: task modal (Dialog) mounts here, at shell level */}
			{chatDocked ? (
				<ResizablePanelGroup
					orientation="horizontal"
					onLayoutChanged={(panelLayout, meta) => {
						if (!meta.isUserInteraction) return;
						const chatSize = panelLayout.chat;
						if (chatSize !== undefined) setSize(chatSize);
					}}
				>
					<ResizablePanel id="gantt">{gantt}</ResizablePanel>
					<ResizableHandle
						withHandle
						className="after:w-1.5 transition-colors hover:bg-border/70"
					/>
					<ResizablePanel
						id="chat"
						defaultSize={`${layout.size}`}
						minSize={MIN_CHAT_PX}
						maxSize={MAX_CHAT_PERCENT}
					>
						<div className="relative flex h-full min-h-0 flex-col">
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label="Свернуть чат"
								onClick={() => setCollapsed(true)}
								className="absolute top-2 right-2 z-10"
							>
								<HugeiconsIcon icon={ArrowRightToLineIcon} strokeWidth={2} />
							</Button>
							{chat}
						</div>
					</ResizablePanel>
				</ResizablePanelGroup>
			) : (
				<div className="h-full w-full">{gantt}</div>
			)}

			{bubbleVisible && (
				<ChatBubble
					onClick={() => {
						if (isDesktop) setCollapsed(false);
						else setSheetOpen(true);
					}}
				/>
			)}

			{chatEnabled && !isDesktop && (
				<Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
					<SheetContent side="right" className="w-full p-0 sm:max-w-md">
						<SheetHeader className="pb-0">
							<SheetTitle>Чат</SheetTitle>
						</SheetHeader>
						{chat}
					</SheetContent>
				</Sheet>
			)}

			<ThemeToggle />
			<Toaster />
		</div>
	);
}
