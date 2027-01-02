export type Kind =
	| 'weight'
	| 'lineHeight'
	| 'tracking'
	| 'fontSize'
	| 'space'
	| 'radius'
	| 'shadow'
	| 'duration'
	| 'zIndex'
	| 'color'
	| 'breakpoint';
export type Area = 'kit' | 'public' | 'team' | 'admin' | 'academy';
export type Counts = Partial<Record<Kind, number>>;
export type Hit = { kind: Kind; value: string };

export const KINDS: Kind[];
export const AREAS: Area[];
export const BREAKPOINTS: number[];
export function definedTokens(source: string): Set<string>;
export function unknownTokens(source: string, known: Set<string>): { name: string; line: number }[];
export function areaOf(path: string): Area | null;
export function styleBlocks(path: string, source: string): { css: string; line: number }[];
export function parseCss(
	css: string,
	firstLine?: number
): {
	decls: { prop: string; value: string; line: number; endLine: number; context: string[] }[];
	atRules: { prelude: string; line: number; endLine: number }[];
	rawOk: { line: number; reason: string }[];
};
export function stripVars(value: string): string;
export function rawValues(prop: string, value: string): Hit[];
export function rawBreakpoints(prelude: string): Hit[];
export function measureFile(
	path: string,
	source: string
): {
	counts: Counts;
	hits: (Hit & { line: number })[];
	allowed: (Hit & { line: number; reason: string })[];
};
export function compare(now: Record<string, Counts>, baseline: Record<string, Counts>): string[];
export function wentDown(now: Record<string, Counts>, baseline: Record<string, Counts>): boolean;
export function formatBaseline(now: Record<string, Counts>): string;
export function totals(now: Record<string, Counts>): Record<Kind, number>;
