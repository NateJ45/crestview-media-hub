// One person's page for coordinators. Sign-offs of Sunday steps write the Training tab
// through setTraining (never down); taking one back keeps the history. Every action re-checks.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { listPeople, listTraining, servicesInRange, todayIso } from '#lib/server/db.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import { listTeamMembers } from '#lib/server/team-members.js';
import { previewByEmail, teamsOfPerson } from '#lib/server/teams-screen.js';
import { derivedSince } from '#lib/teams.js';
import { awayWhy, readsRotaReasons } from '#lib/server/away-reasons.js';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { cancelPlan, planDays, planFor, setPlan } from '#lib/server/newcomer.js';
import { callAction } from '#lib/server/sheet.js';
import { requestPull } from '#lib/server/sync.js';
import { findPerson, profileData } from '#lib/server/people-profile.js';
import { marksTeams } from '#lib/server/person-edit.js';
import { flagsFor } from '#lib/minors.js';
import { getConsentSentences } from '#lib/server/minor-words.js';
import {
	getMinor,
	markMinor,
	removeMark,
	saveConsent,
	saveGuardian,
	supervisionFor,
	type MinorOutcome
} from '#lib/server/minors.js';
import { isTrainingJob, signOff, undoSignOff } from '#lib/server/training-paths.js';
import { clearProblem, liveProblems } from '#lib/server/mail-events.js';
import { stopKey } from '#lib/server/mail-optout.js';
import { listPages } from '#lib/server/wiki.js';
import { thanksFor } from '#lib/server/thanks.js';
import { interestName, interestsOf, markInterestHandled } from '#lib/server/interests.js';
import { streamed } from '#lib/server/stream.js';
import { jobTeam } from '#lib/rota-teams.js';
import { OTHER_DESK } from '#lib/server/admin-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const [profile, pages] = await Promise.all([
		profileData(env.DB, params.name, todayIso()),
		listPages(env.DB)
	]);
	if (!profile) error(404, 'Nobody here has that name.');
	const today = todayIso();
	const rota = profile.person.rota;
	// One side card streams (docs/PERFORMANCE.md "Streaming, 2026-12-04"): "What they see" with the
	// teams beside it. requireCan ran above; it is read only and falls back to null, which the page
	// words calmly. Levels and badges are never shown here: they live in the Academy only.
	// Teams and "What they see", read only (docs/TEAMS-PLAN.md, the Roles screen): the same
	// derived and stored teams the Roles screen lists, and the frame this address would get from
	// the real access rule. No contact detail is drawn from either.
	const side = streamed(async () => {
		const [allPeople, trainingRows, schedule, stored, youthOn, view] = await Promise.all([
			listPeople(env.DB),
			listTraining(env.DB),
			servicesInRange(env.DB, derivedSince(today), '9999-12-31'),
			listTeamMembers(env.DB),
			youthAccountOn(env.DB),
			previewByEmail(env.DB, rota, profile.person.email, env.ADMIN_EMAILS)
		]);
		const teams = teamsOfPerson(
			{ people: allPeople, training: trainingRows, services: schedule, stored, today, youthOn },
			rota
		).map((c) => ({ team: c.team, level: c.level, from: c.derivedFrom }));
		return { teams, view };
	}, null);
	// The rest is awaited, but together: it used to be one read after another.
	const [firstSunday, under18, interestRows, thanks, why] = await Promise.all([
		// The first (shadow) Sunday card: only for people who may plan one.
		can(locals.roles, 'newcomers.manage')
			? Promise.all([planFor(env.DB, rota), planDays(env.DB, today), listPeople(env.DB)]).then(
					([plan, days, people]) => ({
						plan,
						days,
						buddies: people
							.filter((p) => p.status === 'On rota' && p.rota !== rota)
							.map((p) => p.rota)
							.sort((x, y) => x.localeCompare(y))
					})
				)
			: null,
		// Under 18 (minors.read only): the record with its guardian, and prompts about them.
		can(locals.roles, 'minors.read')
			? Promise.all([
					getMinor(env.DB, rota, today),
					supervisionFor(env.DB, today),
					// The sentence under each consent switch: the published document over the draft defaults.
					getConsentSentences(env.DB)
				]).then(([record, sup, sentences]) => ({
					record,
					flags: flagsFor(sup, rota),
					today,
					sentences
				}))
			: null,
		interestsOf(env.DB, rota),
		can(locals.roles, 'thanks.give') ? thanksFor(env.DB, rota, 20) : null,
		// Why they are away on the days listed here, for the leaders who may read it.
		awayWhy(
			env.DB,
			readsRotaReasons(locals.roles),
			profile.upcoming.filter((u) => u.away).map((u) => ({ ...u, away: [rota] })),
			today
		)
	]);
	// Is their address reaching them? (mail.problems only; kind and dates, never the address)
	const mailProblem = can(locals.roles, 'mail.problems')
		? ((await liveProblems(env.DB)).find((p) => stopKey(p.person) === stopKey(rota)) ?? null)
		: null;
	return {
		...profile,
		awayWhy: Object.fromEntries(Object.entries(why).map(([id, by]) => [id, by[rota] ?? ''])),
		mailProblem,
		side,
		under18,
		interests: interestRows.map((i) => ({
			id: i.id,
			name: interestName(i.key),
			at: i.at,
			handled: !!i.handledAt
		})),
		firstSunday,
		thanks,
		guides: pages.map((p) => ({ slug: p.slug, title: p.title })),
		// The teams whose jobs this leader keeps: theirs are changed on the page (LeaderGlance).
		manages: marksTeams(locals.roles)
	};
};

async function who(db: D1Database, name: string) {
	const person = findPerson(await listPeople(db), name);
	if (!person) error(404, 'Nobody here has that name.');
	return person;
}

const answer = (r: MinorOutcome) =>
	r.ok ? { ok: true, message: r.message } : fail(400, { ok: false, message: r.message });

/** Every under-18 change: the capability, then the person from the address, never a field. */
async function minorChange(locals: App.Locals, url: URL, name: string) {
	const { rota: by } = requireCan(locals, 'minors.manage', url);
	return { by, person: (await who(env.DB, name)).rota };
}

export const actions: Actions = {
	minorMark: async ({ locals, url, params, request }) => {
		const { by, person } = await minorChange(locals, url, params.name);
		const f = await request.formData();
		const turns18 = `${f.get('year') ?? ''}-${String(f.get('month') ?? '').padStart(2, '0')}`;
		return answer(await markMinor(env.DB, person, turns18, by));
	},
	minorGuardian: async ({ locals, url, params, request }) => {
		const { by, person } = await minorChange(locals, url, params.name);
		const f = await request.formData();
		return answer(
			await saveGuardian(
				env.DB,
				person,
				{
					name: f.get('guardianName'),
					relationship: f.get('relationship'),
					phone: f.get('guardianPhone'),
					email: f.get('guardianEmail'),
					copy: f.has('copy')
				},
				by
			)
		);
	},
	minorConsent: async ({ locals, url, params, request }) => {
		const { by, person } = await minorChange(locals, url, params.name);
		const f = await request.formData();
		return answer(
			await saveConsent(
				env.DB,
				person,
				{
					team: f.get('team'),
					website: f.get('website'),
					social: f.get('social'),
					sharing: f.get('sharing')
				},
				by
			)
		);
	},
	minorRemove: async ({ locals, url, params }) => {
		const { by, person } = await minorChange(locals, url, params.name);
		return answer(await removeMark(env.DB, person, by));
	},
	// The first (shadow) Sunday: the hub's own table. Nothing goes to the Sheet, no email.
	plan: async ({ locals, url, params, request }) => {
		const { rota } = requireCan(locals, 'newcomers.manage', url);
		const person = await who(env.DB, params.name);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const r = await setPlan(
			env.DB,
			{ person: person.rota, date: field('date'), job: field('job'), buddy: field('buddy') },
			rota,
			todayIso()
		);
		return r.ok ? { ok: true, message: r.message } : fail(r.status, { message: r.message });
	},
	cancelPlan: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'newcomers.manage', url);
		const person = await who(env.DB, params.name);
		const r = await cancelPlan(env.DB, person.rota, rota);
		return r.ok ? { ok: true, message: r.message } : fail(r.status, { message: r.message });
	},
	signOff: async ({ locals, url, params, request }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const person = await who(env.DB, params.name);
		const f = await request.formData();
		const job = String(f.get('job') ?? '');
		if (!isTrainingJob(job)) return fail(400, { message: 'That job is not one we train for.' });
		// Photo and Video are signed off on the Creative desk (/admin/creative/people).
		if (jobTeam(job) !== 'av') return fail(403, { message: OTHER_DESK });
		const r = await signOff(
			{
				db: env.DB,
				callAction: (a) => callAction(env, a),
				refresh: () => requestPull(env, true, rota)
			},
			{
				by: rota,
				person,
				job,
				stepId: String(f.get('step') ?? ''),
				sunday: String(f.get('sunday') ?? ''),
				note: String(f.get('note') ?? ''),
				training: await listTraining(env.DB)
			}
		);
		if (!r.ok) return fail(r.status, { message: r.message });
		return { ok: true, message: r.message };
	},
	// "I'm interested" on an invitation: a coordinator has been in touch, so it leaves "Needs you".
	// The row must be this person's own (the id alone is never trusted). Nothing is emailed.
	mailFixed: async ({ locals, url, params }) => {
		requireCan(locals, 'mail.problems', url);
		const person = await who(env.DB, params.name);
		await clearProblem(env.DB, person.rota);
		return { ok: true, message: 'Marked as fixed. Emails can reach them again.' };
	},
	interestHandled: async ({ locals, url, params, request }) => {
		const { rota } = requireCan(locals, 'rota.read', url);
		const person = await who(env.DB, params.name);
		const id = Number((await request.formData()).get('id'));
		const mine = await interestsOf(env.DB, person.rota);
		if (!mine.some((i) => i.id === id)) return fail(404, { message: 'That is not theirs.' });
		await markInterestHandled(env.DB, id, rota);
		return { ok: true, message: 'Marked as in touch.' };
	},
	undo: async ({ locals, url, params, request }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const person = await who(env.DB, params.name);
		const f = await request.formData();
		const job = String(f.get('job') ?? '');
		if (!isTrainingJob(job)) return fail(400, { message: 'That job is not one we train for.' });
		if (jobTeam(job) !== 'av') return fail(403, { message: OTHER_DESK });
		const r = await undoSignOff(env.DB, rota, person.rota, job, String(f.get('step') ?? ''));
		if (!r.ok) return fail(r.status, { message: r.message });
		return { ok: true, message: r.message };
	}
};
