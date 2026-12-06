// Linked children (docs/GUARDIANS-PLAN.md, docs/REFERENCE.md "Linked children"): a guardian's ask
// waits here for a leader (guardians.manage on every load and action). OK picks the child's Roster
// row (or adds the child with no email of their own), writes the Roster's Guardian column through
// the Sheet (contract 1.12) and makes the link live. Ended links stay for the record. No guardian
// address is ever drawn: a team guardian by first name, anyone else as "not on the team".
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { listPeople } from '#lib/server/db.js';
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
import { requireCan, requireNotActing } from '#lib/server/guards.js';
import { requestPull } from '#lib/server/sync.js';
import type { Actions, PageServerLoad } from './$types';

const first = (s: string) => s.trim().split(/\s+/)[0] || s;

/** Who signs in, in words a leader can read: a first name, or "not on the team". Never an address. */
function guardianWords(l: GuardianLink): string {
	return l.guardianRota ? `${first(l.guardianRota)}, on the team` : 'A guardian not on the team';
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'guardians.manage', url);
	depends('rota:data');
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
};

export const actions: Actions = {
	ok: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'guardians.manage', url);
		requireNotActing(locals);
		const f = await request.formData();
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
	decline: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'guardians.manage', url);
		requireNotActing(locals);
		const id = Number((await request.formData()).get('id'));
		const done = Number.isInteger(id) ? await declineAsk(env.DB, id, rota) : false;
		if (!done) return fail(404, { form: 'decline', id, message: 'That ask was already answered.' });
		return { form: 'decline', id, message: 'Ask closed.' };
	},
	// A child who has turned 18: keeping the link only quiets the Needs you row. Nothing else changes.
	keep: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'guardians.manage', url);
		requireNotActing(locals);
		const id = Number((await request.formData()).get('id'));
		const done = Number.isInteger(id) ? await keepLink(env.DB, id, rota) : false;
		if (!done) return fail(404, { form: 'keep', id, message: 'That link is already settled.' });
		return { form: 'keep', id, message: 'Kept. Nothing else changed.' };
	},
	// "Sign out everywhere" for one linked child: that child's own sessions only (ids-only audit).
	signOut: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'guardians.manage', url);
		requireNotActing(locals);
		const id = Number((await request.formData()).get('id'));
		const link = Number.isInteger(id) ? await liveLinkOf(env.DB, id) : null;
		if (!link) return fail(404, { form: 'signOut', id, message: 'That link is already ended.' });
		await signOutChildEverywhere(env.DB, link, rota);
		return { form: 'signOut', id, message: 'Signed out everywhere.' };
	},
	end: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'guardians.manage', url);
		requireNotActing(locals);
		const id = Number((await request.formData()).get('id'));
		const done = Number.isInteger(id) ? await endLink(env.DB, id, rota) : ({ ok: false } as const);
		if (!done.ok) return fail(404, { form: 'end', id, message: 'That link is already ended.' });
		await clearGuardianColumn(env, env.DB, done.link, rota, () => requestPull(env, true, rota));
		return { form: 'end', id, message: 'The link is ended.' };
	}
};
