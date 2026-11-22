// Live values in block words. Stored copy never freezes a value that comes from the
// request (times from the rota, which job needs people): it holds a token like
// {streamTimes}, replaced at render time from page data. Only these names are tokens;
// any other {braces} are left as they are.
export const TOKENS = {
	streamTimes:
		'Both services and their times, e.g. "Contemporary at 9:00 and Traditional at 11:00"',
	liveTime: 'The time of the streamed service',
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
