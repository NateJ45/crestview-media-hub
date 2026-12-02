// The list pane beside a person's page (ui/ListPane): everyone on the rota with their face, a
// job strip (trained, learning, not yet) and the same in words, and one amber "needs you" chip
// when something waits on a coordinator: a learning step to sign off, or never signed in.
// Filter chips: Needs you, and who serves on the next Sunday. Nothing here is about under 18s
// (that stays behind minors.read on the person's own page). It never reads params, so hopping
// from one person to the next does not run it again. Layout guards do not cover loads: this
// checks 'rota.read' itself.
import { env } from 'cloudflare:workers';
import { TRAINING_INFO } from '#lib/admin-info.js';
import { jobsOf } from '#lib/team.js';
import { requireCan } from '#lib/server/guards.js';
import { recentSignIns } from '#lib/server/admin-data.js';
import { addDays, servicesInRange, todayIso } from '#lib/server/db.js';
import { peopleList } from '#lib/server/people-profile.js';
import type { LayoutServerLoad } from './$types';

const same = (a: string | undefined, b: string) =>
	(a ?? '').trim().toLowerCase() === b.trim().toLowerCase();

export const load: LayoutServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const today = todayIso();
	const [people, signIns, week] = await Promise.all([
		peopleList(env.DB),
		recentSignIns(env.DB, 500),
		servicesInRange(env.DB, today, addDays(today, 6))
	]);
	// The next Sunday's services (both, when there are two).
	const nextDate = week[0]?.date ?? null;
	const nextServices = week.filter((s) => s.date === nextDate);

	return {
		pane: people.map((p) => {
			const level = (l: string) =>
				l === 'Trained' ? 'trained' : l === 'Training' ? 'learning' : 'none';
			const trained = p.jobs.filter((j) => j.level === 'Trained').length;
			const learning = p.jobs.filter((j) => j.level === 'Training').length;
			const signOff = p.jobs.filter((j) => j.level === 'Training' && j.waiting);
			const signedIn = signIns.some((s) => same(s.rota, p.rota));
			const serving = nextServices.some((s) => jobsOf(s, p.rota).length > 0);
			const needs = signOff.length
				? signOff.length === 1
					? `Sign off ${signOff[0].label}`
					: `${signOff.length} sign-offs`
				: !signedIn
					? 'Not signed in yet'
					: null;
			return {
				key: p.rota,
				href: `/admin/people/${encodeURIComponent(p.rota)}`,
				title: p.rota,
				face: p.rota,
				strip: p.jobs.map((j) => ({
					tone: TRAINING_INFO[j.job].tone,
					label: j.label,
					level: level(j.level) as 'trained' | 'learning' | 'none'
				})),
				meta: [
					trained + learning === 0
						? 'Not trained yet'
						: [trained && `Trained on ${trained}`, learning && `learning ${learning}`]
								.filter(Boolean)
								.join(', '),
					serving && 'on Sunday'
				]
					.filter(Boolean)
					.join(' · '),
				badge: needs
					? ({ label: needs, tone: signOff.length ? 'warn' : 'neutral' } as const)
					: undefined,
				tags: [signOff.length || !signedIn ? 'needs' : '', serving ? 'sunday' : ''].filter(Boolean)
			};
		})
	};
};
