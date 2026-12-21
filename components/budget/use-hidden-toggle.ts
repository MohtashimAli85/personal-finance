import { useServerAction } from "@/hooks/use-server-action";

export function useHiddenToggle(
	hidden: boolean,
	save: (hidden: boolean) => Promise<ActionState>,
	onDone: () => void,
) {
	const { isPending, run } = useServerAction();
	const toggle = () => run(() => save(!hidden), onDone);
	return { isPending, toggle };
}
