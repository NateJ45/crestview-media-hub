// What the Creative home's rows read (src/lib/home/creative.ts). Existing reads only, each its own
// try, nothing written. Names of kit are the person's own loans; everything else is a count.
import { can, type AnyRole } from '#lib/capabilities.js';
import { spotsLeft } from '#lib/shoots.js';
import { weekOf } from '#lib/social.js';
import { slotTeam } from '#lib/rota-teams.js';
import type { CreativeFacts } from '#lib/home/creative.js';
import { myKit } from './gear-loans.js';
import { listShoots } from './shoots.js';
import { listGivenTo } from './media-requests.js';
import { openAsksFor } from './shoot-asks.js';
import { listWeek } from './social.js';
import { listReviews, reviewStanding } from './video-review.js';
import type { MySundaysData } from './team-sundays.js';

/** Videos whose newest version has no answer yet. */
export async function reviewsWaiting(db: D1Database): Promise<number> {
	return (await listReviews(db)).filter((r) => reviewStanding(r) === 'pending').length;
}

/** This week's main-account posts that have not gone out. */
export async function postsDue(db: D1Database, today: string): Promise<number> {
	return (await listWeek(db, weekOf(today), 'main')).filter((p) => p.state !== 'posted').length;
}

export async function loadCreativeFacts(
	db: D1Database,
	who: { rota: string; roles: readonly AnyRole[] },
	sundays: Pick<MySundaysData, 'next'>,
	today: string
): Promise<CreativeFacts> {
	const may = { shoots: can(who.roles, 'shoots.read'), social: can(who.roles, 'social.read') };
	const quiet = <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
	const onRota = !!who.rota && can(who.roles, 'team.enter');
	const [shoots, posts, reviews, kit, given, asks] = await Promise.all([
		may.shoots
			? quiet(
					listShoots(db).then(
						(l) =>
							l.filter(
								(s) =>
									s.status === 'open' &&
									s.date >= today &&
									spotsLeft(s) > 0 &&
									!s.claims.some((c) => c.person === who.rota)
							).length
					),
					0
				)
			: 0,
		may.social ? quiet(postsDue(db, today), 0) : 0,
		can(who.roles, 'reviews.read') ? quiet(reviewsWaiting(db), 0) : 0,
		may.shoots && who.rota
			? quiet(
					myKit(db, who.rota).then((l) => l.map((k) => k.name)),
					[]
				)
			: [],
		onRota && can(who.roles, 'requests.send')
			? quiet(
					listGivenTo(db, who.rota).then(
						(l) => l.filter((r) => r.stage !== 'delivered' && r.stage !== 'declined').length
					),
					0
				)
			: 0,
		onRota && may.shoots
			? quiet(
					openAsksFor(db, who.rota, today).then((l) => l.length),
					0
				)
			: 0
	]);
	const jobs = new Set(
		(sundays.next?.jobs ?? []).filter((j) => slotTeam(j.slot) === 'creative').map((j) => j.slot)
	);
	return {
		shoots,
		posts,
		reviews,
		kit,
		given,
		asks,
		cards: may.shoots ? (['photo', 'video'] as const).filter((j) => jobs.has(j)) : [],
		date: sundays.next?.date.slice(0, 10) ?? '',
		may
	};
}
