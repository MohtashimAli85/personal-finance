export function toSearchParams(request: Request): SearchParams {
	const url = new URL(request.url);
	const params: SearchParams = {};
	for (const [key, value] of url.searchParams.entries()) {
		params[key] = value;
	}
	return params;
}
