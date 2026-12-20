// Safeguarding: one leaders' page, /admin/people/safeguarding, with up to three parts (step 11, part 2).
// Each part is the old page it came from and asks that page's own capability, in the data and again in
// every action (layout loads do not guard form actions):
//   - Dates: training dates, `safeguarding.manage` (the page as it was);
//   - Under 18s: who is under 18, `minors.read` (a pastor reads it; it was /admin/people/under-18);
//   - Linked children: a guardian's ask waits for a leader, `guardians.manage` (it was
//     /admin/people/children; every action also refuses a guardian looking at a child's hub).
// A part the person may not open is left out of the page data on the server, never hidden on screen.
// The old addresses forward here and keep exporting their own actions from this module, because a tab
// left open on the old build still posts to them. Nothing here is emailed. No guardian address is ever
// drawn: a team guardian by first name, anyone else as "not on the team".
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { dateState, stateWords } from '#lib/safeguarding.js';
import { CONSENT_SCOPES, minorKey, monthWords } from '#lib/minors.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { requireAnyCan, requireCan, requireNotActing } from '#lib/server/guards.js';
import { minorsNow, supervisionFor } from '#lib/server/minors.js';
import {
	addDate,
	addTraining,
	endDate,
	endTraining,
	listDates,
	listTrainings,
	type Outcome
} from '#lib/server/safeguarding.js';
import {
	confirmLink,
	declineAsk,
	endLink,
	getLink,
	childDevices,
	keepLink,
	liveLinkOf,
	signOutChildEverywhere,
	listAdultLinks,
	listAsks,
	listLinked,
	rosterValueOf,
	type GuardianLink
} from '#lib/server/guardians.js';
import {
	addChildToRoster,
	clearGuardianColumn,
	writeGuardianColumn
} from '#lib/server/guardian-roster.js';
import { requestPull } from '#lib/server/sync.js';

/** Which parts a person may open: one capability each, as on the old pages. */
export function safeguardingParts(roles: readonly AnyRole[]) {
	return {
		dates: can(roles, 'safeguarding.manage'),
		under18: can(roles, 'minors.read'),
		children: can(roles, 'guardians.manage')
	};
}

/** The parts' views, in the order they are offered; the first one a person has is their default. */
export const SAFEGUARDING_VIEWS = ['dates', 'under-18', 'children'] as const;
export type SafeguardingView = (typeof SAFEGUARDING_VIEWS)[number];

/** The page guard: anyone with one of the three; nobody else gets the old refusal. */
export function requireSafeguarding(locals: App.Locals, url: URL) {
	return requireAnyCan(locals, ['safeguarding.manage', 'minors.read', 'guardians.manage'], url);
}

// ---- Dates ----

/** The Dates part's data (`safeguarding.manage`), or null. The fields are the old page's. */
export async function datesDesk(locals: App.Locals) {
	if (!can(locals.roles, 'safeguarding.manage')) return null;
	const today = todayIso();
	const [dates, trainings, people] = await Promise.all([
		listDates(env.DB),
		listTrainings(env.DB, locals.rota ?? 'leader'),
		listPeople(env.DB)
	]);
	return {
		today,
		trainings,
		people: people.map((p) => p.rota).sort((a, b) => a.localeCompare(b)),
		dates: dates.map((d) => ({
			...d,
			state: dateState(d.expiresOn, today),
			words: stateWords(d.expiresOn, today)
		}))
	};
}

const answer = (r: Outcome) =>
	r.ok ? { ok: true, message: r.message } : fail(400, { ok: false, message: r.message });

/** Every change: the capability first, then the person from the address, never a field. */
function by({ locals, url }: Pick<RequestEvent, 'locals' | 'url'>): string {
	return requireCan(locals, 'safeguarding.manage', url).rota;
}

export const datesActions = {
	addDate: async (e: RequestEvent) => {
		const who = by(e);
		const f = await e.request.formData();
		return answer(
			await addDate(
				env.DB,
				{
					person: String(f.get('person') ?? ''),
					trainingId: String(f.get('training') ?? ''),
					doneOn: String(f.get('doneOn') ?? ''),
					expiresOn: String(f.get('expiresOn') ?? '')
				},
				who
			)
		);
	},
	endDate: async (e: RequestEvent) => {
		const who = by(e);
		const f = await e.request.formData();
		return answer(await endDate(env.DB, String(f.get('id') ?? ''), who));
	},
	addTraining: async (e: RequestEvent) => {
		const who = by(e);
		const f = await e.request.formData();
		return answer(await addTraining(env.DB, String(f.get('name') ?? ''), who));
	},
	endTraining: async (e: RequestEvent) => {
		const who = by(e);
		const f = await e.request.formData();
		return answer(await endTraining(env.DB, String(f.get('id') ?? ''), who));
	}
};

// ---- Under 18s ----

/**
 * The Under 18s part's data (`minors.read`: leads, admins and the pastor), or null. No guardian details
 * are loaded here; those are on each person's page.
 */
export async function under18Desk(locals: App.Locals) {
	if (!can(locals.roles, 'minors.read')) return null;
	const today = todayIso();
	const [minors, people, flags] = await Promise.all([
		minorsNow(env.DB, today),
		listPeople(env.DB),
		supervisionFor(env.DB, today)
	]);
	return {
		flags,
		minors: [...minors.values()]
			.map((m) => ({
				person: m.person,
				turns18: m.turns18,
				turns18Words: monthWords(m.turns18),
				guardianOnFile: m.guardianOnFile,
				consent: Object.fromEntries(CONSENT_SCOPES.map((s) => [s, m.consent[s].value])) as Record<
					(typeof CONSENT_SCOPES)[number],
					boolean | null
				>,
				sharing: m.sharing.value,
				// Keyed by rota name: a rename on the Sheet would leave the marker behind.
				onRoster: people.some((p) => minorKey(p.rota) === minorKey(m.person))
			}))
			.sort((a, b) => a.person.localeCompare(b.person))
	};
}

// ---- Linked children ----

const first = (s: string) => s.trim().split(/\s+/)[0] || s;

/** Who signs in, in words a leader can read: a first name, or "not on the team". Never an address. */
function guardianWords(l: GuardianLink): string {
	return l.guardianRota ? `${first(l.guardianRota)}, on the team` : 'A guardian not on the team';
}

/** The Linked children part's data (`guardians.manage`), or null. The fields are the old page's. */
export async function childrenDesk(locals: App.Locals) {
	if (!can(locals.roles, 'guardians.manage')) return null;
	const [asks, linked, people, adults] = await Promise.all([
		listAsks(env.DB),
		listLinked(env.DB),
		listPeople(env.DB),
		listAdultLinks(env.DB)
	]);
	// The child's own sessions (no token, no address): a rough device, when, shared.
	const devices = await Promise.all(linked.map((l) => childDevices(env.DB, l.child)));
	const turned = new Set(adults.map((l) => l.id));
	return {
		asks: asks.map((a) => ({
			id: a.id,
			name: a.askedName,
			jobs: a.jobs,
			askedAt: a.askedAt,
			who: guardianWords(a)
		})),
		linked: linked.map((l, i) => ({
			id: l.id,
			child: l.child,
			who: guardianWords(l),
			adult: turned.has(l.id),
			devices: devices[i]
		})),
		roster: people.map((p) => p.rota).sort((a, b) => a.localeCompare(b))
	};
}

/** Every write: the capability, then never for a guardian acting as the child. */
function leader({ locals, url }: Pick<RequestEvent, 'locals' | 'url'>) {
	const { rota } = requireCan(locals, 'guardians.manage', url);
	requireNotActing(locals);
	return rota;
}

export const childrenActions = {
	ok: async (e: RequestEvent) => {
		const rota = leader(e);
		const f = await e.request.formData();
		const id = Number(f.get('id'));
		const link = Number.isInteger(id) ? await getLink(env.DB, id) : null;
		if (!link || link.state !== 'asked') {
			return fail(404, { form: 'ok', id, message: 'That ask was already answered.' });
		}
		const deps = { env, db: env.DB, refresh: () => requestPull(env, true, rota) };
		let child = String(f.get('child') ?? '').trim();
		if (child === '__new') {
			const added = await addChildToRoster(
				deps,
				rota,
				String(f.get('fullName') ?? ''),
				rosterValueOf(link),
				f.has('onRota')
			);
			if (!added.ok) return fail(added.status, { form: 'ok', id, message: added.message });
			child = added.rota ?? '';
		} else {
			const people = await listPeople(env.DB);
			const row = people.find((p) => p.rota === child);
			if (!row)
				return fail(400, { form: 'ok', id, message: "Pick the child's row on the Roster." });
			const w = await writeGuardianColumn(deps, rota, { ...link, child: row.rota });
			if (!w.ok) return fail(w.status, { form: 'ok', id, message: w.message });
		}
		const r = await confirmLink(env.DB, id, child, rota);
		if (!r.ok) return fail(409, { form: 'ok', id, message: r.message });
		return {
			form: 'ok',
			id,
			message:
				'Linked. If they are under 18, mark them on the Under 18s page and record consent if that is not done yet.'
		};
	},
	// "Not now" is just closing the sheet; this says no for good (kept for the record).
	decline: async (e: RequestEvent) => {
		const rota = leader(e);
		const id = Number((await e.request.formData()).get('id'));
		const done = Number.isInteger(id) ? await declineAsk(env.DB, id, rota) : false;
		if (!done) return fail(404, { form: 'decline', id, message: 'That ask was already answered.' });
		return { form: 'decline', id, message: 'Ask closed.' };
	},
	// A child who has turned 18: keeping the link only quiets the Needs you row. Nothing else changes.
	keep: async (e: RequestEvent) => {
		const rota = leader(e);
		const id = Number((await e.request.formData()).get('id'));
		const done = Number.isInteger(id) ? await keepLink(env.DB, id, rota) : false;
		if (!done) return fail(404, { form: 'keep', id, message: 'That link is already settled.' });
		return { form: 'keep', id, message: 'Kept. Nothing else changed.' };
	},
	// "Sign out everywhere" for one linked child: that child's own sessions only (ids-only audit).
	signOut: async (e: RequestEvent) => {
		const rota = leader(e);
		const id = Number((await e.request.formData()).get('id'));
		const link = Number.isInteger(id) ? await liveLinkOf(env.DB, id) : null;
		if (!link) return fail(404, { form: 'signOut', id, message: 'That link is already ended.' });
		await signOutChildEverywhere(env.DB, link, rota);
		return { form: 'signOut', id, message: 'Signed out everywhere.' };
	},
	end: async (e: RequestEvent) => {
		const rota = leader(e);
		const id = Number((await e.request.formData()).get('id'));
		const done = Number.isInteger(id) ? await endLink(env.DB, id, rota) : ({ ok: false } as const);
		if (!done.ok) return fail(404, { form: 'end', id, message: 'That link is already ended.' });
		await clearGuardianColumn(env, env.DB, done.link, rota, () => requestPull(env, true, rota));
		return { form: 'end', id, message: 'The link is ended.' };
	}
};

/** The same writes under the names Safeguarding uses (its Dates part is the first user of plain verbs). */
export const childrenNamedActions = {
	childOk: childrenActions.ok,
	childDecline: childrenActions.decline,
	childKeep: childrenActions.keep,
	childSignOut: childrenActions.signOut,
	childEnd: childrenActions.end
};

/** What each part's screen is drawn from. */
export type DatesData = NonNullable<Awaited<ReturnType<typeof datesDesk>>>;
export type Under18Data = NonNullable<Awaited<ReturnType<typeof under18Desk>>>;
export type ChildrenData = NonNullable<Awaited<ReturnType<typeof childrenDesk>>>;
