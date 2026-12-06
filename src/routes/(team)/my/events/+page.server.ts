// Events for the team: Upcoming, Mine and Past for the teams the person is on (docs/REFERENCE.md "Events
// rota"). Take an open place, or give yours back. App-owned in D1 (src/lib/server/events.ts);
// nothing goes to the Sheet and nobody is emailed. The person is ALWAYS locals.rota, never a
// form field. Layout guards do not cover form actions, so every action checks again, including
// that the event belongs to a team this person may read (an id cannot be guessed onto).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { placeName, worshipGuests } from '#lib/server/event-guests.js';
import { chatAvailable, viewerOf } from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import {
	PLACE_WORDS,
	eventTeam,
	giveBack,
	listEvents,
	takePlace,
	trainedJobs
} from '#lib/server/events.js';
import { eventViews, mayManageEvent, readableTeams, type HubEvent } from '#lib/events.js';
import type { Actions, PageServerLoad } from './$types';

const first = (n: string) => n.trim().split(/\s+/)[0] ?? n;

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	requireCan(locals, 'events.read', url);
	const today = todayIso();
	// Only people on the rota hold places: a guest's name is typed, so it must never match one.
	const canTake = can(locals.roles, 'team.enter');
	const rota = canTake ? (locals.rota ?? '') : '';
	// One step: the list chains onto the youth setting it needs, and the band guests onto the
	// list (read only when a guest holds a place), beside the reads that need neither.
	const allP = youthAccountOn(env.DB).then((youthOn) =>
		listEvents(env.DB, { teams: readableTeams(locals.roles, youthOn) })
	);
	const [all, trained, guests, chat] = await Promise.all([
		allP,
		trainedJobs(env.DB, rota),
		// A worship band member off the rota holds a place by key; shown by first name only.
		allP.then(async (a) =>
			a.some((e) => e.roles.some((r) => r.places.some((p) => p.person.startsWith('guest:'))))
				? worshipGuests(env.DB, await listPeople(env.DB))
				: []
		),
		// "Talk about this": only when team chat is on and this person may use it. The thread's
		// own JSON door re-checks the event itself (its team, drafts).
		chatAvailable(env.DB, viewerOf(locals))
	]);
	const v = eventViews(all, rota, today);
	// First names only for the people who hold a place; the full rota name stays on the server.
	const view = (e: HubEvent) => ({
		id: e.id,
		team: e.team,
		title: e.title,
		date: e.date,
		start: e.start,
		endTime: e.endTime,
		place: e.place,
		notes: e.notes,
		status: e.status,
		canManage: mayManageEvent(locals.roles, e.team),
		roles: e.roles.map((r) => ({
			id: r.id,
			name: r.name,
			needs: r.needs,
			jobKey: r.jobKey,
			places: r.places.map((p) => ({
				who: placeName(p.person, guests, first),
				mine: !!rota && p.person === rota
			}))
		}))
	});
	// The view (?tab=) is read by the page, never here, so a tab click makes no request
	// (src/lib/view-param.ts).
	return {
		today,
		upcoming: v.upcoming.map(view),
		mine: v.mine.map(view),
		past: v.past.map(view),
		trained,
		canTake,
		canManage: can(locals.roles, 'events.manage'),
		chat
	};
};

/** The event's team must be one this person reads; otherwise it is "not on the list". */
async function readable(locals: App.Locals, id: string): Promise<boolean> {
	const team = await eventTeam(env.DB, id);
	return !!team && readableTeams(locals.roles, await youthAccountOn(env.DB)).includes(team);
}

export const actions: Actions = {
	take: async ({ request, locals, url }) => {
		requireCan(locals, 'events.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const id = url.searchParams.get('id') ?? '';
		if (!(await readable(locals, id))) return fail(404, { id, message: PLACE_WORDS.missing });
		const role = String((await request.formData()).get('role') ?? '');
		const r = await takePlace(env.DB, id, role, rota, todayIso());
		if (!r.ok) return fail(400, { id, message: PLACE_WORDS[r.reason] });
		return { id, done: 'taken' as const };
	},
	giveBack: async ({ locals, url }) => {
		requireCan(locals, 'events.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const id = url.searchParams.get('id') ?? '';
		if (!(await readable(locals, id))) return fail(404, { id, message: PLACE_WORDS.missing });
		const ok = await giveBack(env.DB, id, rota, todayIso());
		if (!ok) return fail(400, { id, message: 'There was no place of yours to give back.' });
		return { id, done: 'given' as const };
	}
};
