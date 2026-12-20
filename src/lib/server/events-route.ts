// The leaders' part of /my/events (it was /admin/events; that address forwards here and still
// exports these actions for a tab left open on the old build). Events for coordinators and team
// leads (docs/REFERENCE.md "Events rota"): add, edit and archive events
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
	copyEvent,
	eventTeam,
	getEvent,
	listEvents,
	publishEvent,
	saveEvent,
	setEventStatus,
	unassignPlace
} from '#lib/server/events.js';
import { setupData } from '#lib/server/admin-data.js';
import { listShoots } from '#lib/server/shoots.js';
import { placeName, worshipGuests, type EventGuest } from '#lib/server/event-guests.js';
import { supervisionFor } from '#lib/server/minors.js';
import { isGuestKey } from '#lib/worship-access.js';
import { validDate } from '#lib/shoots.js';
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
	mayEditEvent,
	mayManageEvent,
	roleTeam,
	teamsWords,
	type EventJobKey,
	type EventStatus
} from '#lib/events.js';
import { derivedSince, isBuiltInTeam, type TeamId } from '#lib/teams.js';
import type { Training } from '#lib/rota-types.js';
import type { Actions } from '@sveltejs/kit';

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
	// The worship band off the rota (signed in at least once), keyed guest:<id>: Worship only.
	const guests: EventGuest[] = teams.includes('worship') ? await worshipGuests(env.DB, people) : [];
	return { people, training, byTeam, guests };
}

/** A guest pick's opaque key: the same hash as a Roster pick, over the guest key. */
const guestPick = (g: EventGuest) => personKeyOf(salt(), g.key);

const trainedIn = (training: readonly Training[], person: string, job: EventJobKey) =>
	(training.find((t) => norm(t.name) === norm(person))?.[job] ?? '').trim() === 'Trained';

/**
 * What a person with `events.manage` sees beside the team's own list: the events they may change,
 * the crew pick lists, the shoot board's shoots and the Sheet's special services (read only) and
 * the supervision prompts (`minors.read` only). The caller has checked `events.manage`.
 */
export async function eventsDesk(locals: App.Locals) {
	const today = todayIso();
	const youthOn = await youthAccountOn(env.DB);
	const teams = manageableTeams(locals.roles, youthOn);
	const [events, { training, byTeam, guests }, shoots, services, flags, { setup }] =
		await Promise.all([
			// Every team's: an event is shared, and any leader may change its shared parts
			// (Youth social only its own leaders').
			listEvents(env.DB, { includeArchived: true, includeDrafts: true }).then((all) =>
				all.filter((e) => mayEditEvent(locals.roles, e.team) && (youthOn || e.team !== 'youth'))
			),
			teamPeople(today, youthOn, teams),
			can(locals.roles, 'shoots.manage') ? listShoots(env.DB) : Promise.resolve([]),
			can(locals.roles, 'rota.read')
				? servicesInRange(env.DB, today, '9999-12-31')
				: Promise.resolve([]),
			// "Check supervision" for events: minors.read only, never a lead without it.
			can(locals.roles, 'minors.read') ? supervisionFor(env.DB, today) : Promise.resolve([]),
			// The first two services' start times, for "Start from" a service.
			setupData(env.DB)
		]);
	const mine = new Set(events.map((e) => e.id));

	const picks = Object.fromEntries(
		await Promise.all(
			teams.map(async (t) => [
				t,
				[
					...(
						await Promise.all(
							byTeam[t].map(async (rota) => ({
								value: await personKeyOf(salt(), rota),
								label: shortLabel(rota),
								rota
							}))
						)
					).sort((a, b) => a.label.localeCompare(b.label)),
					// Then the band off the rota, by first name (Worship only, worship-access.ts).
					...(t === 'worship'
						? await Promise.all(
								guests.map(async (g) => ({
									value: await guestPick(g),
									label: `${g.name} (off the rota)`,
									rota: g.key
								}))
							)
						: [])
				]
			])
		)
	) as Record<TeamId, { value: string; label: string; rota: string }[]>;

	return {
		today,
		teams,
		setup,
		events: events.map((e) => ({
			id: e.id,
			team: e.team,
			teamWords: teamsWords(e),
			// The starting team's leaders publish, archive and copy it.
			owner: teams.includes(e.team),
			title: e.title,
			date: e.date,
			start: e.start,
			endTime: e.endTime,
			place: e.place,
			placeId: e.placeId,
			notes: e.notes,
			status: e.status,
			draft: e.draft,
			// Per row, from the same check every action makes (never a role-name compare).
			canManage: mayEditEvent(locals.roles, e.team),
			roles: e.roles.map((r) => ({
				id: r.id,
				name: r.name,
				needs: r.needs,
				jobKey: r.jobKey,
				team: roleTeam(e.team, r.jobKey),
				// Only that team's leaders change the role or fill it.
				mine: teams.includes(roleTeam(e.team, r.jobKey)),
				places: r.places.map((p) => ({
					id: p.id,
					label: placeName(p.person, guests, shortLabel),
					source: p.source,
					// Still learning the job this role is tied to: shown as a word, never red.
					learning: !!r.jobKey && !isGuestKey(p.person) && !trainedIn(training, p.person, r.jobKey)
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
			.map((s) => ({ id: s.id, date: s.date, note: s.note })),
		// Calm prompts for this person's events only (a lead never gets one: no minors.read).
		supervision: flags.filter((f) => f.kind === 'event' && !!f.event && mine.has(f.event))
	};
}

/** The guest key behind a posted pick (only from the worship guests listed), or null. */
async function resolveGuest(guests: readonly EventGuest[], key: unknown): Promise<string | null> {
	const k = String(key ?? '').trim();
	if (!/^[0-9a-f]{20}$/.test(k)) return null;
	for (const g of guests) if ((await guestPick(g)) === k) return g.key;
	return null;
}

/** The event's team, when this person may manage it; null otherwise (missing or not theirs). */
async function managed(roles: readonly AnyRole[], id: string): Promise<TeamId | null> {
	const team = await eventTeam(env.DB, id);
	return team && mayManageEvent(roles, team) ? team : null;
}

export type EventsDesk = Awaited<ReturnType<typeof eventsDesk>>;

/** The old /admin/events load, for the spec and anything that still wants its own refusal. */
export async function eventsDeskForPage(locals: App.Locals, url: URL) {
	requireCan(locals, 'events.manage', url);
	return eventsDesk(locals);
}

export const eventsActions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'events.manage', url);
		const id = url.searchParams.get('id') ?? '';
		// The shared parts are any leader's; `saveEvent` keeps each role to its own team's leaders.
		const [home, youthOn] = await Promise.all([
			id ? eventTeam(env.DB, id) : Promise.resolve(null),
			youthAccountOn(env.DB)
		]);
		if (id && !(home && mayEditEvent(locals.roles, home)))
			return fail(404, { message: EVENT_WRITE_WORDS.missing });
		const teams = manageableTeams(locals.roles, youthOn);
		const allowed = home && !teams.includes(home) ? [...teams, home] : teams;
		const c = cleanEventInput(await request.formData(), allowed);
		if (!c.ok) return fail(400, { message: EVENT_PROBLEM_WORDS[c.problem] });
		// The events table still holds the four first teams only (docs/TEAMS-AS-DATA-AUDIT.md, slice 5).
		if (!isBuiltInTeam(c.input.team))
			return fail(400, { message: 'A team added in the hub cannot have events of its own yet.' });
		const r = await saveEvent(env.DB, id || null, c.input, rota, new Date(), (t) =>
			teams.includes(t)
		);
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
	// Draft to published: the team sees it from now on. Re-checks the event's team like every action.
	publish: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'events.manage', url);
		const id = url.searchParams.get('id') ?? '';
		if (!(await managed(locals.roles, id)))
			return fail(404, { message: EVENT_WRITE_WORDS.missing });
		if (!(await publishEvent(env.DB, id, rota)))
			return fail(400, { message: 'That event is already shown to the team.' });
		return { published: id };
	},
	// A copy on a new day: roles and counts kept, nobody on them, saved as a draft (D1 only, no email).
	copy: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'events.manage', url);
		const id = url.searchParams.get('id') ?? '';
		if (!(await managed(locals.roles, id)))
			return fail(404, { id, message: EVENT_WRITE_WORDS.missing });
		const date = String((await request.formData()).get('date') ?? '').trim();
		if (!validDate(date)) return fail(400, { id, message: EVENT_PROBLEM_WORDS.date });
		const r = await copyEvent(env.DB, id, date, rota);
		if (!r.ok) return fail(400, { id, message: EVENT_WRITE_WORDS[r.problem] });
		return { copied: r.event.id };
	},
	assign: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'events.manage', url);
		const id = url.searchParams.get('id') ?? '';
		const [event, youthOn] = await Promise.all([getEvent(env.DB, id), youthAccountOn(env.DB)]);
		if (!event || !mayEditEvent(locals.roles, event.team))
			return fail(404, { id, message: EVENT_WRITE_WORDS.missing });
		const f = await request.formData();
		const roleId = String(f.get('role') ?? '');
		const role = event.roles.find((x) => x.id === roleId);
		if (!role) return fail(400, { id, message: PLACE_WORDS.role });
		// The role's own team fills it: its leaders, its people.
		const team = roleTeam(event.team, role.jobKey);
		if (!mayManageEvent(locals.roles, team))
			return fail(403, { id, message: EVENT_WRITE_WORDS['role-team'] });
		const today = todayIso();
		// The key must be someone on that team, On rota, or (Worship only) a band member off the
		// rota; assignPlace then checks the guest rule again on the event and role.
		const { people, byTeam, guests } = await teamPeople(today, youthOn, [team]);
		const key = f.get('person');
		const person =
			(await resolvePersonKey(
				people.filter((p) => byTeam[team].includes(p.rota)),
				salt(),
				key
			)) ?? (await resolveGuest(guests, key));
		if (!person) return fail(400, { id, message: 'Choose someone from the list.' });
		const r = await assignPlace(env.DB, id, roleId, person, rota, today);
		if (!r.ok) return fail(400, { id, message: PLACE_WORDS[r.reason] });
		const placed = r.event.roles
			.find((x) => x.id === roleId)
			?.places.find((p) => p.person === person);
		return { id, done: 'assigned' as const, place: placed?.id ?? '' };
	},
	unassign: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'events.manage', url);
		const id = url.searchParams.get('id') ?? '';
		const event = await getEvent(env.DB, id);
		if (!event || !mayEditEvent(locals.roles, event.team))
			return fail(404, { id, message: EVENT_WRITE_WORDS.missing });
		const place = String((await request.formData()).get('place') ?? '');
		const role = event.roles.find((r) => r.places.some((p) => p.id === place));
		if (role && !mayManageEvent(locals.roles, roleTeam(event.team, role.jobKey)))
			return fail(403, { id, message: EVENT_WRITE_WORDS['role-team'] });
		if (!(await unassignPlace(env.DB, id, place, rota)))
			return fail(400, { id, message: 'That person is not on this event any more.' });
		return { id, done: 'unassigned' as const };
	}
};
