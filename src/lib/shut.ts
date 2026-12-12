// The one line a person sees on their own page when a page they asked for is not open to them and
// the hub sent them home instead (`?shut=<reason>`). The server adds the reason (`shutTo`); the
// root layout shows the words once as a toast and takes the reason off the address. Never a silent
// bounce (flow audit 2026-12-11, package 1). No em-dashes: these show on screen.
/** The one line a person sees on their own page after a page sent them there (`?shut=`). */
export const SHUT_WORDS: Record<'rota', string> = {
	rota: 'That page is for people on the AV rota, so here is your own page.'
};
export type ShutReason = keyof typeof SHUT_WORDS;

/** The landing address with the reason on it (never a loop back to the page they asked for). */
export function shutTo(landing: string, reason: ShutReason = 'rota'): string {
	const [path, query = ''] = landing.split('?');
	const q = new URLSearchParams(query);
	q.set('shut', reason);
	return `${path}?${q.toString()}`;
}

/** The words for a `?shut=` value, or null for anything else (a typed value is never shown). */
export function shutWords(reason: string | null): string | null {
	return reason && Object.hasOwn(SHUT_WORDS, reason) ? SHUT_WORDS[reason as ShutReason] : null;
}
