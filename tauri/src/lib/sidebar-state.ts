export function getSidebarOpen() {
	const match = document.cookie.match(/(?:^|; )sidebar_state=([^;]*)/);
	return match?.[1] !== "false";
}
