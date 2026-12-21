import { useEffect, useState } from "react";
import { useNavigation } from "react-router";

const SHOW_AFTER_MS = 150;

export function useNavigationPending() {
	const navigation = useNavigation();
	const busy = navigation.state !== "idle";
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		if (!busy) return;
		const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
		return () => {
			clearTimeout(timer);
			setVisible(false);
		};
	}, [busy]);

	return busy && visible;
}
