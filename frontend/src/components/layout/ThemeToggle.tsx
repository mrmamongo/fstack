import {
	ComputerIcon,
	Lamp03Icon,
	Moon02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTheme } from "next-themes";
import * as React from "react";

import { Button } from "#/components/ui/button.tsx";

const THEME_CYCLE = ["system", "light", "dark"] as const;
type ThemeChoice = (typeof THEME_CYCLE)[number];

const THEME_LABELS: Record<ThemeChoice, string> = {
	system: "Тема: как в системе",
	light: "Тема: светлая",
	dark: "Тема: тёмная",
};

/**
 * Theme switcher (corner chrome, mirrors the chat bubble bottom-right).
 * Defaults to the browser/system preference (next-themes defaultTheme
 * "system"); each click cycles system → light → dark.
 * Mounted-guard avoids SSR hydration mismatch (resolvedTheme is
 * server-unknown).
 */
export function ThemeToggle() {
	const { theme, setTheme } = useTheme();
	const [mounted, setMounted] = React.useState(false);

	React.useEffect(() => {
		setMounted(true);
	}, []);

	if (!mounted) {
		return (
			<Button
				type="button"
				variant="ghost"
				size="icon-lg"
				aria-label={THEME_LABELS.system}
				className="fixed bottom-6 left-6 z-40 size-12 rounded-full shadow-lg"
			/>
		);
	}

	const current: ThemeChoice = THEME_CYCLE.includes(theme as ThemeChoice)
		? (theme as ThemeChoice)
		: "system";
	const next =
		THEME_CYCLE[(THEME_CYCLE.indexOf(current) + 1) % THEME_CYCLE.length];

	return (
		<Button
			type="button"
			variant="ghost"
			size="icon-lg"
			aria-label={THEME_LABELS[current]}
			title={THEME_LABELS[current]}
			onClick={() => setTheme(next)}
			className="fixed bottom-6 left-6 z-40 size-12 rounded-full bg-background/80 shadow-lg backdrop-blur"
		>
			<HugeiconsIcon
				icon={
					current === "light"
						? Lamp03Icon
						: current === "dark"
							? Moon02Icon
							: ComputerIcon
				}
				strokeWidth={2}
				className="size-5"
			/>
		</Button>
	);
}
