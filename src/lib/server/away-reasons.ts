// The reasons leaders may read beside days away they already see (docs/REFERENCE.md "Away dates on My
// Schedule"). The one reader of other people's reasons. A page asks for the names and days it already
// shows and gets back only reasons whose writer was told, beside the box, that their leaders see it.
// Left out for good: a reason from before 2026-12-19 or from a page still open from then, and everyone
// under 18 or linked to a guardian (asked again here, so a marker added later hides it at once).
// The reasons go into leader page data only: never a shared cache, email, alert, search, export or log.
import { covers } from '#lib/away-dates.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import { minorKey } from '#lib/minors.js';
import { sharedReasons } from './away-store.js';
import { todayIso } from './db.js';
import { chatMinorsNow } from './minors.js';

/** By the key the page gave (a service row's id), then the person as the page names them. */
export type AwayWhy = Record<string, Record<string, string>>;

/**
 * A leader of a team the rota's days away are shown to. Reading the rota is not enough: a pastor sees
 * the days and not the reasons.
 */
export const readsRotaReasons = (roles: readonly AnyRole[]): boolean =>
	(['av', 'creative'] as const).some(
		(t) => can(roles, 'rota.read', t) && can(roles, 'rota.edit', t)
	);

/** A worship leader, who sees the band's days away on the band desk. */
export const readsBandReasons = (roles: readonly AnyRole[]): boolean => can(roles, 'band.manage');

/**
 * Why, for these people on these days. `may` is the caller's own check of the viewer; false reads
 * nothing. Any trouble gives no reasons, never a page that will not open.
 */
export async function awayWhy(
	db: D1Database,
	may: boolean,
	rows: readonly { id: string; date: string; away: readonly string[] }[],
	today = todayIso()
): Promise<AwayWhy> {
	const asked = rows.filter((r) => r.away.length);
	if (!may || !asked.length) return {};
	try {
		const dates = asked.map((r) => r.date.slice(0, 10)).sort();
		const shared = await sharedReasons(db, { from: dates[0], to: dates[dates.length - 1] });
		if (!shared.length) return {};
		const young = await chatMinorsNow(db, today);
		const out: AwayWhy = {};
		for (const r of asked)
			for (const person of r.away) {
				if (young.has(minorKey(person))) continue;
				const said = shared.filter(
					(s) => s.row.person === person && covers(s.row, r.date.slice(0, 10))
				);
				const words = [...new Set(said.map((s) => s.reason))].join('. ');
				if (words) (out[r.id] ??= {})[person] = words;
			}
		return out;
	} catch (e) {
		console.error('away reasons could not be read', (e as Error).name);
		return {};
	}
}
