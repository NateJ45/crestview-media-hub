// The Shoots part (docs/REFERENCE.md "Service page"): the date's Creative shoots with their crew by
// first name, shot list, spots, upload link and day. `shoots.read` or nothing at all. What the form
// needs to change one is in the data only for `shoots.manage`. Read only: `shoots-actions.ts` writes.
import { env } from 'cloudflare:workers';
import { can, type AnyRole } from '#lib/capabilities.js';
import type { ShootsPart } from '#lib/service-shoots.js';
import { isClosed, spotsLeft } from '#lib/shoots.js';
import { allShots, parseShotList } from '#lib/shot-list.js';
import { creativeRotaNames } from '#lib/rota-teams.js';
import { listPeople } from '../db.js';
import { guestFirstNames, holderFirst } from '../guest-names.js';
import { askWords, asksForShoots, type ShootAsk } from '../shoot-asks.js';
import { shootPeople } from '../shoot-people.js';
import { readShootTemplates } from '../shoot-templates.js';
import { listShoots } from '../shoots.js';
import { spotsForShoots } from '../shot-spots.js';
import { tickView, ticksForShoots } from '../shot-ticks.js';
import type { ServiceDay, ServiceViewer } from './context.js';

export async function shootsPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay
): Promise<ShootsPart | null> {
	const roles = viewer.roles as AnyRole[];
	if (viewer.acting || !can(roles, 'shoots.read')) return null;
	const manage = can(roles, 'shoots.manage');
	const canAdd = manage && day.date >= day.today;
	const [all, templates] = await Promise.all([
		listShoots(db),
		canAdd ? readShootTemplates(db) : []
	]);
	const onDay = all.filter((s) => s.date === day.date && s.status !== 'archived');
	// "Add people" (a leader only): a shoot still to come, full or not. The Creative team and the
	// asks come in one read each, never per shoot, and only when some shoot can be asked about.
	const askable = manage ? onDay.filter((s) => s.status === 'open' && s.date >= day.today) : [];
	// Who has got which shot (one read), then first names for everyone on a spot or a tick.
	const ticksP = ticksForShoots(
		db,
		onDay.map((s) => s.id)
	);
	const [spots, ticks, names, people, asks] = await Promise.all([
		spotsForShoots(
			db,
			onDay.map((s) => s.id)
		),
		ticksP,
		ticksP.then((t) =>
			guestFirstNames(db, [
				...onDay.flatMap((s) => s.claims.map((c) => c.person)),
				...[...t.values()].flat().map((x) => x.person)
			])
		),
		askable.length ? listPeople(db) : [],
		askable.length
			? asksForShoots(
					db,
					askable.map((s) => s.id)
				)
			: new Map<string, ShootAsk[]>()
	]);
	const rota = creativeRotaNames(people).toSorted((a, b) => a.localeCompare(b));
	const team = askable.length ? await shootPeople(db, people, env.ADMIN_EMAILS) : [];
	return {
		list: onDay.map((s) => ({
			id: s.id,
			title: s.title,
			start: s.start,
			endTime: s.endTime,
			place: s.place,
			kind: s.kind,
			needs: s.needs,
			open: !isClosed(s, day.today),
			crew: s.claims.map((c) => ({
				who: holderFirst(c.person, names),
				mine: !!viewer.person && c.person === viewer.person,
				job: c.job,
				uploaded: !!c.uploadedAt
			})),
			shots: allShots(parseShotList(s.brief)).map((x) => x.text),
			brief: s.brief,
			ticks: tickView(ticks.get(s.id), viewer.person, names),
			spots: spots[s.id]
				? { mapId: spots[s.id].mapId, names: spots[s.id].spots.map((x) => x.name) }
				: null,
			albumUrl: s.albumUrl,
			uploadBy: s.uploadBy,
			edit: manage
				? {
						seen: s.updatedAt,
						input: {
							date: s.date,
							start: s.start,
							endTime: s.endTime,
							title: s.title,
							place: s.place,
							kind: s.kind,
							needs: s.needs,
							brief: s.brief,
							albumUrl: s.albumUrl,
							uploadBy: s.uploadBy,
							situations: s.situations
						},
						ask: askable.includes(s)
							? {
									people: rota.filter((n) => {
										const list = asks.get(s.id) ?? [];
										return (
											!s.claims.some((c) => c.person === n) &&
											!list.some((a) => a.asked === n && a.status === 'open')
										);
									}),
									team: team.filter((p) => !s.claims.some((c) => c.person === p.key)),
									on: s.claims.map((c) => ({
										key: c.person,
										name: holderFirst(c.person, names),
										job: c.job,
										uploaded: !!c.uploadedAt
									})),
									full: spotsLeft(s) <= 0,
									asked: (asks.get(s.id) ?? []).map((a) => ({
										id: a.id,
										person: a.asked,
										open: a.status === 'open',
										words: askWords(a)
									}))
								}
							: null
					}
				: null
		})),
		today: day.today,
		canAdd,
		canClaim: can(roles, 'shoots.claim'),
		templates
	};
}
