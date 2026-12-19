// The Shoots part (docs/REFERENCE.md "Service page"): the date's Creative shoots with their crew by
// first name, shot list, spots, upload link and day. `shoots.read` or nothing at all. What the form
// needs to change one is in the data only for `shoots.manage`. Read only: `shoots-actions.ts` writes.
import { can, type AnyRole } from '#lib/capabilities.js';
import type { ShootsPart } from '#lib/service-shoots.js';
import { isClosed } from '#lib/shoots.js';
import { allShots, parseShotList } from '#lib/shot-list.js';
import { guestFirstNames, holderFirst } from '../guest-names.js';
import { readShootTemplates } from '../shoot-templates.js';
import { listShoots } from '../shoots.js';
import { spotsForShoots } from '../shot-spots.js';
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
	const [spots, names] = await Promise.all([
		spotsForShoots(
			db,
			onDay.map((s) => s.id)
		),
		guestFirstNames(
			db,
			onDay.flatMap((s) => s.claims.map((c) => c.person))
		)
	]);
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
						}
					}
				: null
		})),
		canAdd,
		canClaim: can(roles, 'shoots.claim'),
		templates
	};
}
