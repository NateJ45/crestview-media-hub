// The `teams` table (migration 0237, docs/TEAMS-AS-DATA-AUDIT.md Part 3, slice 2). Read only for
// now: the words on screen come from it, with the code defaults behind every one. A read that
// fails or returns nothing changes no word, never an error.
import { setTeamNames, type TeamNameRow } from '#lib/team-names.js';
import { setTeamFeatures } from '#lib/team-features.js';

export interface TeamRow extends TeamNameRow {
	line: string;
	tone: string;
	icon: string;
	sort: number;
	/** Shown on the public Try form. */
	listed: boolean;
	retiredAt: string | null;
}

interface Raw {
	key: string;
	name: string;
	workspace_name: string;
	line: string;
	tone: string;
	icon: string;
	sort: number;
	listed: number;
	retired_at: string | null;
	each_service: number;
}

/** Every team row, in order. Throws if the table cannot be read; `loadTeamNames` is the safe one. */
export async function readTeams(db: D1Database): Promise<TeamRow[]> {
	const { results } = await db
		.prepare(
			`SELECT key, name, workspace_name, line, tone, icon, sort, listed, retired_at, each_service
			 FROM teams ORDER BY sort, key`
		)
		.all<Raw>();
	return results.map((r) => ({
		key: r.key,
		name: r.name,
		workspaceName: r.workspace_name,
		line: r.line,
		tone: r.tone,
		icon: r.icon,
		sort: r.sort,
		listed: r.listed === 1,
		retiredAt: r.retired_at,
		eachService: r.each_service === 1
	}));
}

/** Read the words and make them current for this request. A failed read keeps the code defaults. */
export async function loadTeamNames(db: D1Database | undefined): Promise<TeamNameRow[]> {
	let rows: TeamNameRow[] = [];
	try {
		if (db)
			rows = (await readTeams(db)).map((t) => ({
				key: t.key,
				name: t.name,
				workspaceName: t.workspaceName,
				retired: t.retiredAt !== null,
				eachService: t.eachService
			}));
	} catch (e) {
		console.error('[teams] read failed', (e as Error).message);
	}
	setTeamNames(rows);
	return rows;
}

/**
 * Read which parts each team has (the `team_features` table) and make them current for this
 * request. A read that fails or returns nothing keeps the code defaults, so a failure never gives
 * more access than the defaults do (src/lib/team-features.ts).
 */
export async function loadTeamFeatures(db: D1Database | undefined): Promise<void> {
	let rows: { team: string; feature: string }[] = [];
	try {
		if (db)
			rows = (
				await db.prepare(`SELECT team, feature FROM team_features`).all<{
					team: string;
					feature: string;
				}>()
			).results;
	} catch (e) {
		console.error('[teams] features read failed', (e as Error).message);
	}
	setTeamFeatures(rows);
}
