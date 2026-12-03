// Events for coordinators and team leads (README "Events rota"): add, edit and archive events
// (never delete), and staff them. A lead sees and changes only their own team's events
// (`mayManageEvent`, re-checked on the event's team in EVERY action); coordinators and admins
// every team's. Beside them, read only: the shoot board's shoots and the Sheet's special
// services, so the dates sit together without copying either. Nothing goes to the Sheet and
// nobody is emailed. Names reach the page as first name and last initial; a "Put someone in"
// pick posts an opaque key (`personKeyOf`), resolved here, never a name.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { listPeople, listTraining, servicesInRange, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import {
	EVENT_WRITE_WORDS,
	PLACE_WORDS,
	assignPlace,
	eventTeam,
	listEvents,
	saveEvent,
	setEventStatus,
	unassignPlace
} from '#lib/server/events.js';
import { listShoots } from '#lib/server/shoots.js';
import { listTeamMembers } from '#lib/server/team-members.js';
import {
	personKeyOf,
	resolvePersonKey,
	shortLabel,
	teamsScreen
} from '#lib/server/teams-screen.js';
import {
	EVENT_PROBLEM_WORDS,
	cleanEventInput,
	manageableTeams,
	mayManageEvent,
	type EventJobKey,
	type EventStatus
} from '#lib/events.js';
import { derivedSince, type TeamId } from '#lib/teams.js';
import type { Training } from '#lib/rota-types.js';
import type { Actions, PageServerLoad } from './$types';

const salt = () => env.BETTER_AUTH_SECRET ?? '';
const norm = (s: string) => s.trim().toLowerCase();

/** Who is on each team (stored and derived), On rota only: the "Put someone in" lists. */
async function teamPeople(today: string, youthOn: boolean, teams: readonly TeamId[]) {
	const [people, training, services, stored] = await Promise.all([
		listPeople(env.DB),
		listTraining(env.DB),
		servicesInRange(env.DB, derivedSince(today), '9999-12-31'),
		listTeamMembers(env.DB)
	]);
	const rows = teamsScreen({
		people,
		training,
		services,
		stored,
		today,
		youthOn,
		viewer: { mode: 'admin' }
	});
	const onTeam = new Map<string, Set<TeamId>>(
		rows.map((r) => [r.key, new Set(r.teams.map((c) => c.team))])
	);
	const byTeam = Object.fromEntries(teams.map((t) => [t, [] as string[]])) as Record<
		TeamId,
		string[]
	>;
	for (const p of people) {
		const mine = onTeam.get(`rota:${norm(p.rota)}`);
		if (!mine) continue;
		for (const t of teams) if (mine.has(t)) byTeam[t].push(p.rota);
	}
	return { people, training, byTeam };
}

const trainedIn = (training: readonly Training[], person: string, job: EventJobKey) =>
	(training.find((t) => norm(t.name) === norm(person))?.[job] ?? '').trim() === 'Trained';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'events.manage', url);
	depends('rota:data');
	const today = todayIso();
	const youthOn = await youthAccountOn(env.DB);
	const teams = manageableTeams(locals.roles, youthOn);
	const [events, { training, byTeam }, shoots, services] = await Promise.all([
		listEvents(env.DB, { teams, includeArchived: true }),
		teamPeople(today, youthOn, teams),
		can(locals.roles, 'shoots.manage') ? listShoots(env.DB) : Promise.resolve([]),
		can(locals.roles, 'rota.read')
			? servicesInRange(env.DB, today, '9999-12-31')
			: Promise.resolve([])
	]);

	const picks = Object.fromEntries(
		await Promise.all(
			teams.map(async (t) => [
				t,
				(
					await Promise.all(
						byTeam[t].map(async (rota) => ({
							value: await personKeyOf(salt(), rota),
							label: shortLabel(rota),
							rota
						}))
					)
				).sort((a, b) => a.label.localeCompare(b.label))
			])
		)
	) as Record<TeamId, { value: string; label: string; rota: string }[]>;

	return {
		today,
		teams,
		events: events.map((e) => ({
			id: e.id,
			team: e.team,
			title: e.title,
			date: e.date,
			start: e.start,
			endTime: e.endTime,
			place: e.place,
			notes: e.notes,
			status: e.status,
			roles: e.roles.map((r) => ({
				id: r.id,
				name: r.name,
				needs: r.needs,
				jobKey: r.jobKey,
				places: r.places.map((p) => ({
					id: p.id,
					label: shortLabel(p.person),
					source: p.source,
					// Still learning the job this role is tied to: shown as a word, never red.
					learning: !!r.jobKey && !trainedIn(training, p.person, r.jobKey)
				}))
			}))
		})),
		// The pick lists carry keys and short labels only; the Roster name stays here.
		picks: Object.fromEntries(
			teams.map((t) => [t, picks[t].map(({ value, label }) => ({ value, label }))])
		) as Record<TeamId, { value: string; label: string }[]>,
		shoots: shoots
			.filter((s) => s.status !== 'archived')
			.map((s) => ({
				id: s.id,
				title: s.title,
				date: s.date,
				start: s.start,
				endTime: s.endTime,
				place: s.place,
				needs: s.needs,
				taken: s.claims.length
			})),
		specials: services
			.filter((s) => s.special)
			.map((s) => ({ id: s.id, date: s.date, note: s.note }))
	};
};

/** The event's team, when this person may manage it; null otherwise (missing or not theirs). */
async function managed(roles: readonly AnyRole[], id: string): Promise<TeamId | null> {
	const team = await eventTeam(env.DB, id);
	return team && mayManageEvent(roles, team) ? team : null;
}

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'events.manage', url);
		const id = url.searchParams.get('id') ?? '';
		if (id && !(await managed(locals.roles, id)))
			return fail(404, { message: EVENT_WRITE_WORDS.missing });
		const allowed = manageableTeams(locals.roles, await youthAccountOn(env.DB));
		const c = cleanEventInput(await request.formData(), allowed);
		if (!c.ok) return fail(400, { message: EVENT_PROBLEM_WORDS[c.problem] });
		const r = await saveEvent(env.DB, id || null, c.input, rota);
		if (!r.ok) return fail(400, { message: EVENT_WRITE_WORDS[r.problem] });
		return { saved: r.event.id };
	},
	status: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'events.manage', url);
		const id = url.searchParams.get('id') ?? '';
		const to = (url.searchParams.get('to') ?? '') as EventStatus;
		if (to !== 'open' && to !== 'archived') return fail(400, { message: 'Pick open or archived.' });
		if (!(await managed(locals.roles, id)))
			return fail(404, { message: EVENT_WRITE_WORDS.missing });
		if (!(await setEventStatus(env.DB, id, to, rota)))
			return fail(400, { message: 'Nothing changed.' });
		return { changed: to };
	},
	assign: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'events.manage', url);
		const id = url.searchParams.get('id') ?? '';
		const team = await managed(locals.roles, id);
		if (!team) return fail(404, { id, message: EVENT_WRITE_WORDS.missing });
		const f = await request.formData();
		const today = todayIso();
		// The key must be someone on this event's team, On rota.
		const { people, byTeam } = await teamPeople(today, await youthAccountOn(env.DB), [team]);
		const person = await resolvePersonKey(
			people.filter((p) => byTeam[team].includes(p.rota)),
			salt(),
			f.get('person')
		);
		if (!person) return fail(400, { id, message: 'Choose someone from the list.' });
		const r = await assignPlace(env.DB, id, String(f.get('role') ?? ''), person, rota, today);
		if (!r.ok) return fail(400, { id, message: PLACE_WORDS[r.reason] });
		return { id, done: 'assigned' as const };
	},
	unassign: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'events.manage', url);
		const id = url.searchParams.get('id') ?? '';
		if (!(await managed(locals.roles, id)))
			return fail(404, { id, message: EVENT_WRITE_WORDS.missing });
		const place = String((await request.formData()).get('place') ?? '');
		if (!(await unassignPlace(env.DB, id, place, rota)))
			return fail(400, { id, message: 'That person is not on this event any more.' });
		return { id, done: 'unassigned' as const };
	}
};
