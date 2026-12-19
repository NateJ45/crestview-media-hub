// Events for the team: Upcoming, Mine and Past for the teams the person is on (docs/REFERENCE.md "Events
// rota"). Take an open place, or give yours back. App-owned in D1 (src/lib/server/events.ts);
// nothing goes to the Sheet and nobody is emailed. The person is ALWAYS locals.rota, never a
// form field. Layout guards do not cover form actions, so every action checks again, including
// that the event belongs to a team this person may read (an id cannot be guessed onto).
// Leaders (step 11, docs/REFERENCE.md "Events rota"): what /admin/events and /admin/meetings did is
// here too, in place: `desk` (events.manage: add, edit, crew, copy, publish, archive, the shoots
// and special services beside them, supervision prompts for minors.read) and `meetings`
// (meetings.edit) are left out of the data for anyone without the capability, and every leader
// action checks its own again. `events.manage` includes worship leads, who lack events.read: they
// open this page and get the desk and nothing of the team's own lists (`canRead` false).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { placeName, worshipGuests } from '#lib/server/event-guests.js';
import { chatAvailable, viewerOf } from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { eventsActions, eventsDesk } from '#lib/server/events-route.js';
import { meetingsDesk, startMeeting } from '#lib/server/meetings-route.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import {
	PLACE_WORDS,
	getEvent,
	giveBack,
	listEvents,
	takePlace,
	trainedJobs
} from '#lib/server/events.js';
import {
	eventViews,
	mayEditEvent,
	onTeams,
	readableTeams,
	roleTeam,
	teamsWords,
	type HubEvent
} from '#lib/events.js';
import type { Actions, PageServerLoad } from './$types';

const first = (n: string) => n.trim().split(/\s+/)[0] ?? n;

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	const canRead = can(locals.roles, 'events.read');
	const canManage = can(locals.roles, 'events.manage');
	const canMeet = can(locals.roles, 'meetings.edit');
	// Anyone who may do none of the three gets the old refusal.
	if (!canRead && !canManage && !canMeet) requireCan(locals, 'events.read', url);
	// The leaders' reads start with the team's own, in one step.
	const [team, desk, meetings] = await Promise.all([
		canRead ? teamEvents(locals) : null,
		canManage ? eventsDesk(locals) : null,
		canMeet ? meetingsDesk(locals) : null
	]);
	return {
		...(team ?? noTeamLists()),
		canRead,
		canManage,
		/** The leaders' events screen (events.manage); absent otherwise. */
		desk,
		/** The leaders' meetings screen (meetings.edit); absent otherwise. */
		meetings
	};
};

/** What a leader without events.read gets in place of the team's lists: empty ones. */
const noTeamLists = (): Awaited<ReturnType<typeof teamEvents>> => ({
	today: todayIso(),
	upcoming: [],
	mine: [],
	past: [],
	trained: [],
	canTake: false,
	chat: false
});

/** The team's own lists (events.read): Upcoming, Mine and Past for the teams the person is on. */
async function teamEvents(locals: App.Locals) {
	const today = todayIso();
	// Only people on the rota hold places: a guest's name is typed, so it must never match one.
	const canTake = can(locals.roles, 'team.enter');
	const rota = canTake ? (locals.rota ?? '') : '';
	// One step: the list chains onto the youth setting it needs, and the band guests onto the
	// list (read only when a guest holds a place), beside the reads that need neither.
	const youthP = youthAccountOn(env.DB);
	const allP = youthP.then((youthOn) =>
		listEvents(env.DB, { teams: readableTeams(locals.roles, youthOn) })
	);
	const [youthOn, all, trained, guests, chat] = await Promise.all([
		youthP,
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
	// A shared event's roles are each their own team's: a place is taken on your own teams'.
	const teams = readableTeams(locals.roles, youthOn);
	// First names only for the people who hold a place; the full rota name stays on the server.
	const view = (e: HubEvent) => ({
		id: e.id,
		team: e.team,
		teamWords: teamsWords(e),
		title: e.title,
		date: e.date,
		start: e.start,
		endTime: e.endTime,
		place: e.place,
		notes: e.notes,
		status: e.status,
		canManage: mayEditEvent(locals.roles, e.team),
		roles: e.roles.map((r) => ({
			id: r.id,
			name: r.name,
			needs: r.needs,
			jobKey: r.jobKey,
			join: teams.includes(roleTeam(e.team, r.jobKey)),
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
		chat
	};
}

/**
 * The event, when this person reads one of the teams on it, and the teams they read; otherwise it
 * is "not on the list".
 */
async function readable(locals: App.Locals, id: string) {
	const [event, youthOn] = await Promise.all([getEvent(env.DB, id), youthAccountOn(env.DB)]);
	const teams = readableTeams(locals.roles, youthOn);
	return event && onTeams(event, teams) ? { event, teams } : null;
}

export const actions: Actions = {
	// The leaders' actions, each re-checking its own capability (and the event's team).
	...eventsActions,
	startMeeting,
	take: async ({ request, locals, url }) => {
		requireCan(locals, 'events.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const id = url.searchParams.get('id') ?? '';
		const found = await readable(locals, id);
		if (!found) return fail(404, { id, message: PLACE_WORDS.missing });
		const role = String((await request.formData()).get('role') ?? '');
		// Another team's role on a shared event is not theirs to take.
		const picked = found.event.roles.find((r) => r.id === role);
		if (picked && !found.teams.includes(roleTeam(found.event.team, picked.jobKey)))
			return fail(403, { id, message: PLACE_WORDS.team });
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
