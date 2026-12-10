// Me (docs/REFERENCE.md "Worship band rota", step 3): availability (most a month, services, a short
// note), away dates and the quarterly check-in. The person is always `bandWho(locals)`. Away dates go to
// the shared `away_dates` through away-store only, never to the AV rota (a band-only person is not on
// it). Dark behind `bandRota`.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { addDays, todayIso } from '#lib/server/db.js';
import { addAway, endAway, liveAway } from '#lib/server/away-store.js';
import { listBandMembers, listPositions, setBandPrefs } from '#lib/server/band-rota.js';
import { lastBandCheckIn, saveBandCheckIn } from '#lib/server/band-member.js';
import { bandBy, requireBand, bandWho } from '#lib/server/band-route.js';
import { bandPath } from '#lib/server/band-path.js';

// A course or guide step links to its page; anything else is words only.
const stepHref = (kind: string, ref: string) =>
	!ref ? '' : kind === 'course' ? `/my/learn/c/${ref}` : kind === 'guide' ? `/wiki/${ref}` : '';
import type { Actions, PageServerLoad } from './$types';

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** A band check-in is "due" when the last one is over this many days old (about a quarter). */
const QUARTER_DAYS = 90;

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	await requireBand(locals, url, 'band.read');
	depends('band:data');
	const rota = bandWho(locals);
	const today = todayIso();
	const [members, positions, away, last, path] = await Promise.all([
		listBandMembers(env.DB),
		listPositions(env.DB),
		rota ? liveAway(env.DB, { person: rota, from: today }) : [],
		rota ? lastBandCheckIn(env.DB, rota) : null,
		bandPath(env.DB)
	]);
	const me = members.find((m) => m.rota === rota) ?? null;
	return {
		today,
		path: {
			title: path.title,
			steps: path.steps.map((x) => ({ title: x.title, href: stepHref(x.kind, x.ref) }))
		},
		onBand: !!me,
		me: me && { maxPerMonth: me.maxPerMonth, services: me.services, note: me.note },
		positions: positions.map((p) => ({ id: p.id, name: p.name })),
		away: away.map((a) => ({ id: a.id, kind: a.kind, from: a.from, to: a.to })),
		lastCheckIn: last ? last.slice(0, 10) : null,
		checkInDue: !last || last.slice(0, 10) < addDays(today, -QUARTER_DAYS)
	};
};

export const actions: Actions = {
	prefs: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const r = await setBandPrefs(env.DB, {
			rota: bandWho(locals),
			maxPerMonth: text(f, 'maxPerMonth'),
			services: text(f, 'services'),
			note: text(f, 'note'),
			by: bandBy(w)
		});
		if (!r.ok)
			return fail(400, { message: 'Those answers could not be saved. Check them and try again.' });
		return { message: 'Saved.' };
	},
	away: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const from = text(f, 'from');
		const to = text(f, 'to') || from;
		if (!ISO.test(from) || !ISO.test(to) || to < from || to < todayIso())
			return fail(400, { message: 'Pick a first day, and a last day that is not before it.' });
		await addAway(env.DB, {
			person: bandWho(locals),
			kind: to === from ? 'date' : 'range',
			from,
			to,
			by: bandWho(locals),
			source: 'self',
			sheet: 'none'
		});
		return { message: 'Saved. The worship leader can see you are away.' };
	},
	back: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		await endAway(env.DB, [Number.parseInt(text(f, 'id'), 10)], bandWho(locals), bandWho(locals));
		return { message: 'Taken off.' };
	},
	checkin: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		await saveBandCheckIn(env.DB, bandWho(locals), {
			services: text(f, 'services'),
			maxPerMonth: text(f, 'maxPerMonth'),
			wants: f.getAll('wants').map(String),
			note: text(f, 'note')
		});
		return { message: 'Thanks, that is sent to the worship leader.' };
	}
} satisfies Actions;
