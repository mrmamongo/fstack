import { BubbleChatIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "#/components/ui/button.tsx";

/**
 * Floating chat bubble (Intercom-style, bottom-right) — the only floating
 * chrome in the app. Shown when the chat is enabled and the docked panel
 * is not visible (collapsed on desktop, or mobile → opens the Sheet).
 */
export function ChatBubble({
	onClick,
	label = "Открыть чат",
}: {
	onClick: () => void;
	label?: string;
}) {
	return (
		<Button
			type="button"
			variant="default"
			size="icon-lg"
			aria-label={label}
			onClick={onClick}
			className="fixed right-6 bottom-6 z-40 size-12 rounded-full shadow-lg"
		>
			<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-5" />
		</Button>
	);
}
