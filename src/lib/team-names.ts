// The words for each team, from the `teams` table (docs/TEAMS-AS-DATA-AUDIT.md Part 3, slice 2).
// Pure, no imports, so any module that holds a table of team words can listen without pulling in
// anything else. Each such table keeps its own code default and registers with `onTeamNames`: a
// row that is missing, blank or for a team the code does not know leaves the default untouched.
// Words, and how a team fills its places: nothing here decides who may do what.

/** The words one `teams` row carries that the screens read. */
export interface TeamNameRow {
	key: string;
	/** "AV", "Creative": the short name (`TEAM_LABELS`). */
	name: string;
	/** "AV Team", "Worship band": the workspace switcher's name; empty = use the short name. */
	workspaceName: string;
	/** Retired: gone from pickers, still on past rows (slice 7). Absent = not retired. */
	retired?: boolean;
	/** "Different people at each service" (migration 0251). Absent = the team's code default. */
	eachService?: boolean;
}

let current: readonly TeamNameRow[] = [];
const listeners = new Set<(rows: readonly TeamNameRow[]) => void>();

/** The words for `key` in these rows, or null to keep the code default. */
export function teamNameIn(
	rows: readonly TeamNameRow[],
	key: string,
	field: 'name' | 'workspaceName' = 'name'
): string | null {
	const v = rows.find((r) => r.key === key)?.[field];
	return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** The rows now in force (the layout hands them to the browser so it draws the same words). */
export const currentTeamNames = (): readonly TeamNameRow[] => current;

/** Make these the words on screen. Null or empty puts every default back. */
export function setTeamNames(rows: readonly TeamNameRow[] | null | undefined): void {
	current = rows ?? [];
	for (const f of listeners) f(current);
}

/** A table of team words listens here; it is called now with what is current, and on every change. */
export function onTeamNames(f: (rows: readonly TeamNameRow[]) => void): void {
	listeners.add(f);
	f(current);
}
