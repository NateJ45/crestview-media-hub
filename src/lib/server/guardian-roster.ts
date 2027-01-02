// The Roster's Guardian column (Sheet contract 1.12, column T). Written ONLY by a leader's OK of a
// link, and by ending one (back to blank), through the signed setRosterField / addRosterPerson
// actions with `expected`. Never D1 (the next pull refreshes the mirror), never a phone, never the
// under-18 record. The audit rows carry the field name and nothing else: never a name or an address.
import { personByRota } from './db.js';
import { linksOfChild, rosterValueOf, type GuardianLink } from './guardians.js';
import { send, type RosterDeps, type RosterOutcome } from './roster-setup.js';
import type { SheetEnv } from './sheet.js';

/** The Roster's Guardian cell for a child, as the mirror holds it now ('' when none). */
async function currentCell(db: D1Database, child: string): Promise<string> {
	return (await personByRota(db, child))?.guardian ?? '';
}

/**
 * After a leader's OK: the Guardian column says who signs in for the child. A child already
 * carrying a guardian there (a second guardian) is left as it is: the column holds one value and
 * the other link lives in the hub.
 */
export async function writeGuardianColumn(
	deps: RosterDeps,
	by: string,
	link: Pick<GuardianLink, 'child' | 'guardianRota' | 'guardianEmail'>
): Promise<RosterOutcome> {
	const current = await currentCell(deps.db, link.child);
	if (current) return { ok: true, message: 'The hub already has a guardian for them.' };
	const value = rosterValueOf(link);
	const r = await send(
		deps,
		by,
		{ action: 'setRosterField', by, name: link.child, field: 'guardian', value, expected: '' },
		{ field: 'guardian' },
		'Guardian',
		'guardian'
	);
	if (!r.ok) return r;
	await deps.refresh?.().catch(() => {});
	return { ok: true, message: 'Saved.' };
}

/**
 * A leader adds the child to the Roster from the ask, with no email of their own: the Guardian
 * column carries the way in. Not on the rota yet unless the leader says so.
 */
export async function addChildToRoster(
	deps: RosterDeps,
	by: string,
	fullName: string,
	guardianValue: string,
	onRota: boolean
): Promise<RosterOutcome> {
	const name = fullName.trim();
	if (name.length < 2 || name.length > 80) {
		return { ok: false, status: 400, message: "Add the child's full name.", field: 'name' };
	}
	const r = await send(
		deps,
		by,
		{
			action: 'addRosterPerson',
			by,
			name,
			guardian: guardianValue,
			status: onRota ? 'On rota' : 'Not on rota'
		},
		{ field: 'guardian', status: onRota ? 'On rota' : 'Not on rota' },
		'Name',
		'name'
	);
	if (!r.ok) return r;
	await deps.refresh?.().catch(() => {});
	return {
		ok: true,
		rota: r.rota ?? name,
		message: onRota
			? 'Added to People and the schedule.'
			: 'Added to People. Not on the schedule yet, so their parent sees them greyed until a leader puts them on it.'
	};
}

/**
 * After a link ends: the Guardian cell goes to the child's next live guardian, or back to blank.
 * Only when the cell still holds the value this link wrote (anyone else's edit stands). Never
 * throws: the link is already ended in the hub whatever the Sheet says.
 */
export async function clearGuardianColumn(
	env: SheetEnv,
	db: D1Database,
	link: GuardianLink,
	by: string,
	refresh?: () => Promise<unknown>,
	fetcher?: typeof fetch
): Promise<void> {
	try {
		const current = await currentCell(db, link.child);
		const mine = rosterValueOf(link);
		if (!current || current.toLowerCase() !== mine.toLowerCase()) return;
		const rest = await linksOfChild(db, link.child);
		const next = rest.length ? rosterValueOf(rest[0]) : '';
		await send(
			{ env, db, refresh, fetcher },
			by,
			{
				action: 'setRosterField',
				by,
				name: link.child,
				field: 'guardian',
				value: next,
				expected: current
			},
			{ field: 'guardian', cleared: next === '' },
			'Guardian',
			'guardian'
		);
		await refresh?.().catch(() => {});
	} catch (e) {
		console.error('[guardians] roster clear failed', (e as Error).message);
	}
}
