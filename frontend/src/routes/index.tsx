import { createFileRoute } from "@tanstack/react-router";

import { ChatPanel } from "#/components/chat/ChatPanel.tsx";
import { GanttWorkspace } from "#/components/gantt/GanttWorkspace.tsx";
import { AppShell } from "#/components/layout/AppShell.tsx";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
	return <AppShell gantt={<GanttWorkspace />} chat={<ChatPanel />} />;
}
