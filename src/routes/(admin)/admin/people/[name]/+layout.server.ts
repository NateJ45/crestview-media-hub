// The list pane beside a person's page (ui/ListPane): everyone on the rota, with how many jobs
// they are trained on or learning. It never reads params, so hopping from one person to the
// next does not run it again. Layout guards do not cover loads: this checks 'rota.read' itself.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { peopleList } from '#lib/server/people-profile.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const people = await peopleList(env.DB);
	return {
		pane: people.map((p) => {
			const trained = p.jobs.filter((j) => j.level === 'Trained').length;
			const learning = p.jobs.filter((j) => j.level === 'Training').length;
			return {
				key: p.rota,
				href: `/admin/people/${encodeURIComponent(p.rota)}`,
				title: p.rota,
				meta:
					trained + learning === 0
						? 'Not trained on a job yet'
						: [trained && `Trained on ${trained}`, learning && `learning ${learning}`]
								.filter(Boolean)
								.join(', ')
			};
		})
	};
};
