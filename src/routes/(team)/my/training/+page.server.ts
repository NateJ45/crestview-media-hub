// In-app training update (replaces the training Google Form). Off (404) unless FORMS_IN_APP is "on".
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { listPeople, listTraining } from '#lib/server/db.js';
import {
	TRAINING_JOBS,
	TRAINING_LEVELS,
	resultMessage,
	sendForm,
	trainingDefaults,
	trainingPayload
} from '#lib/server/forms.js';
import { formsDeps, requireFormsOn } from '#lib/server/forms-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	requireFormsOn();
	depends('rota:data');
	const [people, training] = await Promise.all([listPeople(env.DB), listTraining(env.DB)]);
	const me = people.find((p) => p.rota === locals.rota);
	return {
		jobs: [...TRAINING_JOBS],
		levels: [...TRAINING_LEVELS],
		defaults: trainingDefaults(me, training)
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		requireFormsOn();
		const f = await request.formData();
		const text = (k: string) => String(f.get(k) ?? '');
		const values = {
			jobs: {
				camera: text('camera'),
				sound: text('sound'),
				pro: text('pro'),
				stream: text('stream')
			},
			note: text('note')
		};
		const rota = locals.rota!;
		const r = await sendForm(formsDeps(), rota, trainingPayload(rota, values));
		if (r.state === 'ok') return { sent: true as const };
		return fail(r.state === 'invalid' ? 400 : 409, {
			state: r.state,
			message: resultMessage(r),
			values
		});
	}
};
