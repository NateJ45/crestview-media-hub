// This week's songs (docs/REFERENCE.md "Worship band rota", "Practice page"): for each coming band
// Sunday the setlist in order with key, tempo, links and notes, the Spotify playlist, the rehearsal
// time, the sermon theme and the readings. Everyone with `band.read` reads. A band member writes
// only their own "learned the set" tick, and a choir member only their own "Can you sing?" (the
// person is `locals.rota` or `personKey(locals)`, never a form field). Every load AND action goes
// through `requireBand`. Dark behind `bandRota`.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { addDays, todayIso } from '#lib/server/db.js';
import { answerRehearsal } from '#lib/server/band-rehearsal.js';
import { practiceDays } from '#lib/server/band-practice.js';
import { setLearned } from '#lib/server/band-setlist.js';
import { isOnChoir, myChoirAnswers, setChoirSunday } from '#lib/server/choir.js';
import { bandWho, requireBand } from '#lib/server/band-route.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

const WEEKS = 4;
const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	await requireBand(locals, url, 'band.read');
	depends('band:data');
	const today = todayIso();
	const rota = bandWho(locals);
	const me = personKey(locals);
	const days = await practiceDays(env.DB, {
		from: today,
		to: addDays(today, WEEKS * 7 - 1),
		viewer: rota
	});
	const onChoir = await isOnChoir(env.DB, me);
	const answers = onChoir
		? await myChoirAnswers(
				env.DB,
				me,
				days.map((d) => d.date)
			)
		: new Map<string, 'yes' | 'no'>();
	return {
		days: days.map((d) => ({ ...d, choirAnswer: answers.get(d.date) ?? '' })),
		onChoir
	};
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
	// The choir member's own answer for one Sunday; 'clear' takes it back.
	sing: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		const f = await request.formData();
		const a = text(f, 'answer');
		const ok = await setChoirSunday(env.DB, {
			person: personKey(locals),
			date: text(f, 'date'),
			answer: a === 'yes' || a === 'no' ? a : null
		});
		if (!ok) return fail(409, { message: 'You are not on the choir list.' });
		return {
			message: a === 'yes' ? 'Thanks, see you there.' : a === 'no' ? 'Noted.' : 'Taken back.'
		};
	}
} satisfies Actions;
