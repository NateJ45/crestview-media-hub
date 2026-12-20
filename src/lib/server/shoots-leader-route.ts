// The Creative team's shoots for leaders: post, edit, mark done, archive (never delete), ask
// someone, withdraw the ask. It used to be the page /admin/shoots; since step 11 it is part of
// /my/shoots (`shoots.manage` only), and the old address forwards there but still answers the old
// actions below, for a tab left open on the old build. App-owned in D1 (src/lib/server/shoots.ts);
// nothing goes to the Sheet and nobody is emailed. Layout guards do not cover form actions, so
// every action checks 'shoots.manage' again.
import { env } from 'cloudflare:workers';
import { fail, type Actions } from '@sveltejs/kit';
import { listPeople, todayIso } from '#lib/server/db.js';
import { creativeRotaNames } from '#lib/rota-teams.js';
import {
	ASK_WORDS,
	askForShoot,
	askWords,
	asksForShoots,
	withdrawShootAsk
} from '#lib/server/shoot-asks.js';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { minorsNow } from '#lib/server/minors.js';
import { guestFirstNames } from '#lib/server/guest-names.js';
import {
	PUT_ON_WORDS,
	createShoot,
	listShoots,
	putOnShoot,
	setShootStatus,
	unclaimShoot,
	updateShoot
} from '#lib/server/shoots.js';
import { shootPeople } from '#lib/server/shoot-people.js';
import { personKey } from '#lib/server/person-key.js';
import { prefillFor } from '#lib/server/chat-prefill.js';
import { readShootTemplates } from '#lib/server/shoot-templates.js';
import { SHOOT_PROBLEM_WORDS, type ShootStatus } from '#lib/shoots.js';

/**
 * What a leader sees on the shoot board: every shoot (archived too), the templates, the under-18
 * marker, who may be asked and who was asked. The caller has already checked `shoots.manage`
 * (the new page leaves the field out of its data otherwise).
 */
export async function loadLeaderShoots(locals: App.Locals, url: URL) {
	const today = todayIso();
	const [prefill, shoots, minors, templates] = await Promise.all([
		// A chat message's "Add to the shoot board": its words for a new shoot's brief.
		prefillFor(locals, url),
		listShoots(env.DB, { includeArchived: true }),
		// Who gets the under-18 marker beside their claim (minors.read only).
		can(locals.roles, 'minors.read') ? minorsNow(env.DB, today) : null,
		// "Start from a template": the published list, else the built-in ones.
		readShootTemplates(env.DB)
	]);
	// A spot held off the rota is keyed guest:<sign-in id>: leaders see the first name, never the key.
	// "Ask someone": the Creative rota, and who was asked about each shoot still to come (one query).
	const coming = shoots.filter((s) => s.status === 'open' && s.date >= today).map((s) => s.id);
	const [names, people, asks] = await Promise.all([
		guestFirstNames(
			env.DB,
			shoots.flatMap((s) => s.claims.map((c) => c.person))
		),
		listPeople(env.DB),
		asksForShoots(env.DB, coming)
	]);
	const team = await shootPeople(env.DB, people, env.ADMIN_EMAILS);
	const shown = names.size
		? shoots.map((s) => ({
				...s,
				claims: s.claims.map((c) =>
					names.has(c.person) ? { ...c, person: `${names.get(c.person)} (off the rota)` } : c
				)
			}))
		: shoots;
	return {
		prefill,
		shoots: shown,
		today,
		templates,
		under18: minors ? [...minors.keys()] : [],
		askable: creativeRotaNames(people).toSorted((a, b) => a.localeCompare(b)),
		/** Who a leader may put straight on, and who is on each shoot still to come ("Take off"). */
		team,
		on: Object.fromEntries(
			shoots
				.filter((s) => coming.includes(s.id))
				.map((s) => [
					s.id,
					s.claims.map((c) => ({
						key: c.person,
						name: names.get(c.person) ?? c.person,
						job: c.job,
						uploaded: !!c.uploadedAt
					}))
				])
		),
		asks: Object.fromEntries(
			[...asks].map(([id, list]) => [
				id,
				list.map((a) => ({
					id: a.id,
					person: a.asked,
					open: a.status === 'open',
					words: askWords(a)
				}))
			])
		)
	};
}

const STATUSES: ShootStatus[] = ['open', 'done', 'archived'];

interface Event {
	request: Request;
	locals: App.Locals;
	url: URL;
}

export const leaderShootActions: Actions = {
	save: async ({ request, locals, url }: Event) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const f = await request.formData();
		const id = url.searchParams.get('id') ?? '';
		const raw = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
		const r = id ? await updateShoot(env.DB, id, raw, rota) : await createShoot(env.DB, raw, rota);
		if (!r.ok)
			return fail(400, {
				message:
					r.problem === 'missing' || r.problem === 'stale'
						? 'That shoot is not on the board any more.'
						: SHOOT_PROBLEM_WORDS[r.problem],
				values: raw
			});
		return { saved: r.shoot.id };
	},
	/** "Ask someone": one Creative person, one shoot. The yes is the person's own claim. */
	ask: async ({ request, locals, url }: Event) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const f = await request.formData();
		const people = await listPeople(env.DB);
		const r = await askForShoot(
			env.DB,
			url.searchParams.get('id') ?? '',
			String(f.get('person') ?? ''),
			String(f.get('job') ?? '') || null,
			creativeRotaNames(people),
			rota,
			todayIso()
		);
		if (!r.ok) return fail(400, { message: ASK_WORDS[r.reason], ask: true });
		return { asked: r.id };
	},
	/** "Put them on": someone who has already said yes. The same write as the service page's. */
	putOn: async ({ request, locals, url }: Event) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const f = await request.formData();
		const team = await shootPeople(env.DB, await listPeople(env.DB), env.ADMIN_EMAILS);
		const r = await putOnShoot(
			env.DB,
			url.searchParams.get('id') ?? '',
			String(f.get('person') ?? ''),
			String(f.get('job') ?? '') || null,
			team.map((p) => p.key),
			rota || personKey(locals),
			todayIso()
		);
		if (!r.ok) return fail(400, { message: PUT_ON_WORDS[r.reason], ask: true });
		return { putOn: true };
	},
	takeOff: async ({ request, locals, url }: Event) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const f = await request.formData();
		const ok = await unclaimShoot(
			env.DB,
			url.searchParams.get('id') ?? '',
			String(f.get('person') ?? ''),
			new Date(),
			rota || personKey(locals)
		);
		if (!ok) return fail(400, { message: 'They have no spot to take back here.', ask: true });
		return { takenOff: true };
	},
	withdrawAsk: async ({ request, locals, url }: Event) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const f = await request.formData();
		const ok = await withdrawShootAsk(env.DB, String(f.get('ask') ?? ''), rota);
		if (!ok) return fail(400, { message: 'That ask has already been answered.', ask: true });
		return { withdrawn: true };
	},
	status: async ({ locals, url }: Event) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const to = (url.searchParams.get('to') ?? '') as ShootStatus;
		if (!STATUSES.includes(to)) return fail(400, { message: 'Pick open, done or archived.' });
		const ok = await setShootStatus(env.DB, url.searchParams.get('id') ?? '', to, rota);
		if (!ok) return fail(404, { message: 'That shoot is not on the board any more.' });
		return { changed: to };
	}
};
