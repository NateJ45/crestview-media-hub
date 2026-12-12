// Setlists, the band's one page per Sunday (docs/REFERENCE.md "Worship band rota", "Practice page";
// flow audit 8 merged "This week" and "Setlists" here): for each coming band Sunday the setlist in
// order with key, tempo, links, notes and each singer's own key, the Spotify playlist, the rehearsal
// time, the sermon theme and the readings. Everyone with `band.read` reads. A band member writes
// only their own "learned the set" tick and their own key (the person is `bandWho(locals)`, never
// a form field). Every load AND action goes through `requireBand`. Dark behind `bandRota`.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { addDays, todayIso } from '#lib/server/db.js';
import { answerRehearsal } from '#lib/server/band-rehearsal.js';
import { practiceDays } from '#lib/server/band-practice.js';
import { setLearned, setSingerKey } from '#lib/server/band-setlist.js';
import { bandWho, requireBand } from '#lib/server/band-route.js';
import type { Actions, PageServerLoad } from './$types';

const WEEKS = 4;
const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	await requireBand(locals, url, 'band.read');
	depends('band:data');
	const today = todayIso();
	const rota = bandWho(locals);
	const days = await practiceDays(env.DB, {
		from: today,
		to: addDays(today, WEEKS * 7 - 1),
		viewer: rota
	});
	return { days };
};

export const actions: Actions = {
	// The person's own answer for a service's rehearsal ('clear' takes it back).
	rehearsal: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const a = text(f, 'answer');
		const ok = await answerRehearsal(env.DB, {
			rota: bandWho(locals),
			serviceKey: text(f, 'serviceKey'),
			answer: a === 'yes' || a === 'no' ? a : null
		});
		if (!ok) return fail(409, { message: 'There is no rehearsal on a service you are on.' });
		return {
			message: a === 'yes' ? 'Thanks, see you there.' : a === 'no' ? 'Noted.' : 'Taken back.'
		};
	},
	learned: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const on = text(f, 'on') !== 'no';
		const ok = await setLearned(env.DB, {
			rota: bandWho(locals),
			serviceKey: text(f, 'serviceKey'),
			on
		});
		if (!ok) return fail(409, { message: 'You are not on that service.' });
		return { message: on ? 'Thanks, noted.' : 'Taken back.' };
	},
	// A person's own key for a song on a service they hold a seat on (`setSingerKey` checks); the
	// person is `bandWho(locals)`, never a form field.
	myKey: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const r = await setSingerKey(env.DB, {
			setlistId: Number.parseInt(text(f, 'id'), 10),
			rota: bandWho(locals),
			songKey: text(f, 'songKey'),
			by: bandWho(locals)
		});
		if (!r.ok)
			return fail(400, {
				message:
					r.reason === 'invalid'
						? 'A key looks like C, F#, Bb or Am.'
						: 'That song is not there any more.'
			});
		return { message: 'Your key is saved.' };
	}
} satisfies Actions;
