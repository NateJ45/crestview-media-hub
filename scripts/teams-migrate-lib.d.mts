export const MIGRATOR: string;
export const SEEDER: string;
export const OLD_GRANTS: Record<string, { team: string; level: 'member' | 'lead' }>;
export const OLD_GRANT_NAMES: string[];
export const GRANTS_QUERY: string;
export const MEMBERS_QUERY: string;
export const PEOPLE_QUERY: string;
export const TRAINING_QUERY: string;
export const SETUP_QUERY: string;
export const SERVICES_QUERY: (since: string) => string;
export const USAGE_OF: Record<string, 'main' | 'youth'>;

export interface GrantRow {
	id: number;
	subject: string;
	kind: 'rota' | 'email';
	role: string;
	name?: string | null;
}
export interface MemberRow {
	id: number;
	subject: string;
	kind: 'rota' | 'email';
	team: string;
	level: string;
}
export interface Wanted {
	kind: 'rota' | 'email';
	subject: string;
	team: string;
	level: 'member' | 'lead';
	name: string | null;
	grantIds: number[];
}
export interface GrantsPlan {
	inserts: Wanted[];
	raises: (Wanted & { id: number; from: string })[];
	skips: Wanted[];
	grantIds: number[];
}
export interface Person {
	rota: string;
	email: string;
	status: string;
}
export interface SeedRow {
	name: string;
	subject: string;
	status: string;
	why: string;
}
export interface SeedPlan {
	add: SeedRow[];
	covered: SeedRow[];
	coordinators: { name: string; why: string }[];
	unmatched: { name: string; why: string }[];
}
export interface ServiceRow {
	date: string;
	slots: Record<string, string>;
}
export interface CheckReport {
	capability: string;
	before: string[];
	after: string[];
	gained: string[];
	lost: string[];
	usedAndLost: { name: string; uses: number }[];
	traced: boolean;
}

export function sqlString(s: unknown): string;
export function whoOf(row: { kind: string; subject: string; name?: string | null }): string;
export function auditSql(now: string, who: string, action: string, detail: unknown): string;
export function planGrants(grants: GrantRow[], members: MemberRow[]): GrantsPlan;
export function grantsSql(plan: GrantsPlan, now: string): string[];
export function unverifiedGrants(
	grants: GrantRow[],
	members: MemberRow[]
): { id: number; role: string; who: string }[];
export function archiveSql(grantIds: number[], now: string): string[];
export function actorsQueries(since: string, opts?: { account?: 'main' | 'youth' }): string[];
export function serviceOf(row: Record<string, unknown>): ServiceRow;
export function whyText(counts: Record<string, number>): string;
export function tally(
	rows: { name: string | null; what: string; n: number }[]
): Map<string, Record<string, number>>;
export function planSeed(input: {
	actors: { name: string | null; what: string; n: number }[];
	people: Person[];
	training: Record<string, string | null>[];
	services: ServiceRow[];
	members: MemberRow[];
	today: string;
	skipNames?: string[];
}): SeedPlan;
export function seedSql(plan: SeedPlan, now: string): string[];
export function seedMarkdown(plan: SeedPlan, d: { today: string; since: string }): string;
export function checkReport(input: {
	capability: string;
	after: string[];
	people: Person[];
	grants: GrantRow[];
	members: MemberRow[];
	training: Record<string, string | null>[];
	services: ServiceRow[];
	setupCoordinators?: string;
	adminEmails?: string;
	today: string;
	usage: Map<string, number> | null;
	youthOn?: boolean;
	/** The row that applies today; defaults to the live map (a spec passes a row from before a step 7 change). */
	now?: readonly string[];
}): CheckReport;
export function parseCoordinators(text: string | null | undefined): string[];
export function derivedSince(today: string): string;
export function todayChurch(now?: Date): string;
