// Which sidebar groups a person has opened or folded by hand (nav_groups, migration 0159): per
// person, in D1, never in the browser. The person is always personKey(locals). No row means the
// default. Nothing is deleted: a change updates the row. Never throws on read.
import { NAV_GROUP_IDS } from '#lib/team.js';

export async function getNavGroups(
	db: D1Database,
	person: string
): Promise<Record<string, boolean>> {
	if (!person) return {};
	try {
		const { results } = await db
			.prepare(`SELECT group_id AS g, open AS o FROM nav_groups WHERE person = ?`)
			.bind(person)
			.all<{ g: string; o: number }>();
		return Object.fromEntries((results ?? []).map((r) => [r.g, r.o === 1]));
	} catch {
		return {};
	}
}

/** Returns false for a group id that does not exist (nothing is written). */
export async function setNavGroup(
	db: D1Database,
	person: string,
	group: string,
	open: boolean,
	now = new Date()
): Promise<boolean> {
	if (!person || !(NAV_GROUP_IDS as readonly string[]).includes(group)) return false;
	await db
		.prepare(
			`INSERT INTO nav_groups (person, group_id, open, updated_at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT(person, group_id) DO UPDATE SET open = ?3, updated_at = ?4`
		)
		.bind(person, group, open ? 1 : 0, now.toISOString())
		.run();
	return true;
}
