// Live values in block words. Stored copy never freezes a value that comes from the
// request (times from the rota, which job needs people): it holds a token like
// {streamTimes}, replaced at render time from page data. Only these names are tokens;
// any other {braces} are left as they are.
import { serviceName } from '#lib/catalog.js';
export const TOKENS = {
	get streamTimes() {
		return `Both services and their times, e.g. "${serviceName('Contemporary')} at 9:00 and ${serviceName('Traditional')} at 11:00"`;
	},
	liveTime: 'The time of the streamed service',
	rooms:
		'The rooms the services are in, e.g. "Main Sanctuary" (they come from Rota setup, never typed here)',
	coordinators: 'The leaders, e.g. "Nathan, Josh or Leslie" (names come from the AV leaders list)',
	creativeLeads:
		'The Creative team leads, e.g. "Jess or Nathan" (names come from Links and checks)',
	worshipLeads: 'The worship leaders, e.g. "Leslie" (names come from Links and checks)',
	job: 'A job name: the one that needs the most help, or the open tab'
} as const;

export type TokenName = keyof typeof TOKENS;
export type TokenValues = Partial<Record<TokenName, string>>;

/** Replace the known tokens that have a value; leave everything else alone. */
export function fillTokens(text: string, values: TokenValues): string {
	return text.replace(/\{(\w+)\}/g, (all, name: string) => {
		const v = Object.hasOwn(TOKENS, name) ? values[name as TokenName] : undefined;
		return v ?? all;
	});
}

/** Fill tokens in every string of a page's blocks (nested), for values known to the whole page. */
export function fillPageTokens<T>(value: T, values: TokenValues): T {
	if (typeof value === 'string') return fillTokens(value, values) as T;
	if (Array.isArray(value)) return value.map((v) => fillPageTokens(v, values)) as T;
	if (value && typeof value === 'object')
		return Object.fromEntries(
			Object.entries(value).map(([k, v]) => [k, fillPageTokens(v, values)])
		) as T;
	return value;
}
