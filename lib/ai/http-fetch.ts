export const providerFetch: typeof fetch = (input, init) => fetch(input, init);

export const localServerFetch: typeof fetch = providerFetch;
