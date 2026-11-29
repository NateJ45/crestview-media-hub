export const IMPORT_BY: string;
export const IMPORT_NOTE: string;
export const GEAR_ID_RE: RegExp;
export const GEAR_KEYS: string[];
export const PANIC_KEYS: string[];
export function sqlString(s: unknown): string;
export function gearIdFor(name: string, room: string, salt?: number): string;

export interface GearRowClean {
	id: string;
	name: string;
	kind: string;
	job: string;
	room: string;
	purpose: string;
	guides: string[];
	state: string;
	notes: string;
}
export interface PanicRowClean {
	slug: string;
	title: string;
	job: string;
	tries: { text: string; guide: string }[];
	grab: string;
	gear: string[];
	fallback: string;
}
export interface Skipped {
	index: number;
	problems: string[];
}
export interface Plan<T> {
	ok: { index: number; value: T }[];
	skipped: Skipped[];
	dropped: Record<string, number>;
	warnings: string[];
}
export function checkGearRow(row: unknown): {
	value?: GearRowClean;
	problems?: string[];
	dropped: string[];
};
export function checkPanicRow(row: unknown): {
	value?: PanicRowClean;
	problems?: string[];
	dropped: string[];
};
export function planGear(rows: unknown): Plan<GearRowClean>;
export function planPanic(rows: unknown, gearIds?: Set<string> | null): Plan<PanicRowClean>;
export function gearSql(g: GearRowClean, at: string): string;
export function panicSql(c: PanicRowClean, at: string): string[];
export function buildSql(
	gearPlan: Plan<GearRowClean> | null,
	panicPlan: Plan<PanicRowClean> | null,
	at: string
): string;
export function d1NameFrom(jsonc: string): string | null;
export function parseArgs(argv: string[]): {
	gearFile: string | null;
	panicFile: string | null;
	mode: 'dry' | 'local' | 'remote';
	yesRemote: boolean;
	errors: string[];
};
