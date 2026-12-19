// The band's section of the service page's Times (docs/LEADER-PAGES-PLAN.md step 11, the band desk
// moved here): the rehearsal words and notes a band member read on the band desk, the "band needed"
// switch, and for a worship leader what the desk also held: who is short, who is away (with the
// reasons a worship leader may read), and the worship team people not on the band yet. Read only.
// The writes are `band-desk-actions.ts`. It names no band table: every read goes through band-rota.ts.
import { covers } from '#lib/away-dates.js';
import { needsShort, serviceWarnings } from '#lib/band.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import type { BandDetail, BandPart } from '#lib/service-times.js';
import { withReasons } from '#lib/whos-away.js';
import { awayWhy, readsBandReasons } from '../away-reasons.js';
import { liveAway } from '../away-store.js';
import {
	bandAddable,
	bandSeatStates,
	listBandPeople,
	listPositions,
	seatsForShort,
	type BandServiceView
} from '../band-rota.js';
import type { RehearsalView } from '../band-rehearsal.js';
import type { ServiceDay, ServiceViewer } from './context.js';

/** A band service's words: a special's own name, else the Sunday service it sits beside. */
export const bandTitle = (s: { name: string; kind: string }) =>
	s.name ||
	(s.kind === 'cont' ? 'Contemporary' : s.kind === 'trad' ? 'Traditional' : 'Special service');

/**
 * The band section for one date. `services` is the date's band services (needed or not),
 * `rehearsals` the structured rehearsals of the needed ones (their own row says the words).
 * `salt` is the server secret that keys the "not on the band yet" picks: without it that list is
 * left out (a read that is not a request, such as a spec).
 */
export async function bandPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay,
	services: readonly BandServiceView[],
	rehearsals: ReadonlyMap<string, RehearsalView>,
	salt?: string
): Promise<BandPart | undefined> {
	const roles = viewer.roles as AnyRole[];
	if (!can(roles, 'band.read') || viewer.acting) return undefined;
	const manage = can(roles, 'band.manage');
	const shown = manage ? services : services.filter((s) => s.needed);
	if (!shown.length) return undefined;
	const coming = day.date >= day.today;
	const needed = shown.filter((s) => s.needed);

	const [states, positions, people, away, addable] = await Promise.all([
		coming && needed.length ? bandSeatStates(db, needed).catch(() => ({})) : {},
		coming && needed.length ? listPositions(db) : [],
		manage && coming && needed.length ? listBandPeople(db, { withContact: false }) : null,
		manage && coming && needed.length ? liveAway(db, { from: day.date, to: day.date }) : [],
		manage && coming && needed.length && salt !== undefined
			? bandAddable(db, salt).catch(() => [])
			: []
	]);

	// The people who plan the band see why the band's people are away, as the desk's Away row said.
	const mine = new Map((people?.members ?? []).map((m) => [m.rota, m.label]));
	const goneKeys = [
		...new Set(away.filter((a) => mine.has(a.person) && covers(a, day.date)).map((a) => a.person))
	];
	const why = await awayWhy(
		db,
		readsBandReasons(roles),
		[{ id: day.date, date: day.date, away: goneKeys }],
		day.today
	);
	const reasons = why[day.date] ?? {};
	const gone = goneKeys.map((p) =>
		withReasons([mine.get(p) ?? p], { [mine.get(p) ?? p]: reasons[p] ?? '' })
	);

	const details: BandDetail[] = shown.map((s) => {
		const holds = s.seats.some((x) => x.person !== '' && x.person === viewer.person);
		const lacking = s.needed
			? needsShort(serviceWarnings(seatsForShort(s, states), positions).map((w) => w.word))
			: [];
		return {
			key: s.key,
			title: bandTitle(s),
			needed: s.needed,
			version: s.version,
			words: s.needed && !rehearsals.has(s.key) ? s.rehearsalAt : '',
			rehearsalAt: manage ? s.rehearsalAt : '',
			notes: s.needed && (manage || holds) ? s.notes : '',
			short: lacking,
			away: manage && s.needed ? gone.join(', ') : ''
		};
	});

	const name = new Map(positions.map((p) => [p.id, p.name]));
	const open = manage
		? needed.flatMap((s) =>
				s.seats
					.filter((x) => x.person === '')
					.map((x) => ({
						value: `${s.key}|${x.positionId}|${x.seat}`,
						label: `${name.get(x.positionId) ?? 'Seat'}${x.seat > 1 ? ` ${x.seat}` : ''}${
							needed.length > 1 ? `, ${bandTitle(s)}` : ''
						}`
					}))
			)
		: [];

	// Nothing to read, nothing to change and nothing to say: no section.
	const worth = details.some((d) => d.words || d.notes || d.short.length || d.away) || manage;
	if (!worth) return undefined;
	return {
		services: details,
		edit: manage,
		addable: addable.map((a) => ({ key: a.key, label: a.label })),
		open
	};
}
