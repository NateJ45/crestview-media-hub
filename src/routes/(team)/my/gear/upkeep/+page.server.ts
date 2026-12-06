// Gear upkeep: the recurring jobs on gear and rooms (docs/REFERENCE.md "Gear, faults and panic cards").
// Anyone with `gear.read` sees the schedule and marks a job done (the person is always
// `locals.rota`); only `gear.manage` changes the schedule. D1 only: no Sheet, no email.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { listGear } from '#lib/server/gear.js';
import {
	archiveUpkeep,
	createUpkeep,
	listUpkeep,
	markUpkeepDone,
	updateUpkeep,
	upkeepLogs
} from '#lib/server/gear-upkeep.js';
import { listPages } from '#lib/server/wiki.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'gear.read', url);
	const manage = can(locals.roles, 'gear.manage');
	// One step, and one query for every job's log (it was a read per job).
	const jobsP = listUpkeep(env.DB);
	const [jobs, items, pages, logs] = await Promise.all([
		jobsP,
		manage ? listGear(env.DB) : Promise.resolve([]),
		listPages(env.DB),
		jobsP.then((js) =>
			upkeepLogs(
				env.DB,
				js.map((j) => j.id),
				3
			)
		)
	]);
	const titles = new Map(pages.map((p) => [p.slug, p.title]));
	return {
		today: todayIso(),
		manage,
		jobs: jobs.map((j) => ({
			...j,
			guideTitle: j.guide ? (titles.get(j.guide) ?? '') : '',
			log: logs.get(j.id) ?? []
		})),
		// The leaders' form pickers.
		items: items.map((g) => ({ id: g.id, name: g.name, room: g.room })),
		guides: manage ? pages.map((p) => ({ slug: p.slug, title: p.title })) : []
	};
};

const field = (f: FormData, k: string) => String(f.get(k) ?? '');
const inputOf = (f: FormData) => ({
	what: field(f, 'what'),
	gearId: field(f, 'gearId'),
	room: field(f, 'room'),
	everyN: field(f, 'everyN'),
	everyUnit: field(f, 'everyUnit'),
	role: field(f, 'role'),
	howto: field(f, 'howto'),
	guide: field(f, 'guide'),
	firstDue: field(f, 'firstDue')
});

export const actions: Actions = {
	// Layout loads do not guard form actions, so each one checks here.
	done: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.read', url);
		const f = await request.formData();
		const r = await markUpkeepDone(
			env.DB,
			rota,
			field(f, 'id'),
			field(f, 'expected'),
			field(f, 'note')
		);
		if (r.ok) return { done: field(f, 'id'), message: 'Marked done. The next date is set.' };
		if (r.reason === 'already')
			return {
				done: field(f, 'id'),
				message: 'Someone just marked that one done. It is up to date.'
			};
		return fail(404, { message: 'That job is not on the list any more.' });
	},
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const f = await request.formData();
		const id = field(f, 'id');
		const r = id
			? await updateUpkeep(env.DB, rota, id, inputOf(f))
			: await createUpkeep(env.DB, rota, inputOf(f));
		if (r.ok) return { saved: r.id };
		if ('missing' in r) return fail(404, { message: 'That job is not on the list any more.' });
		return fail(400, { problems: r.problems, editing: id });
	},
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const f = await request.formData();
		if (!(await archiveUpkeep(env.DB, rota, field(f, 'id'))))
			return fail(404, { message: 'That job is not on the list any more.' });
		return { archived: true };
	}
};
