// The booth page for live captions (docs/CAPTIONS-PLAN.md). Needs captions.run to open; every
// action checks its own capability (layout guards do not cover form actions). The person is
// always personKey(locals), never a form field. Switched off means the page says so and nothing
// can start.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { CAPTION_LIMITS } from '#lib/captions.js';
import {
	archiveTranscript,
	captionState,
	endRun,
	listTranscripts,
	makeLink,
	resetLinks,
	setCaptions,
	setKeep,
	startRun
} from '#lib/server/captions.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'captions.run', url);
	const [state, kept] = await Promise.all([
		captionState(env.DB, env),
		can(locals.roles, 'captions.transcripts') ? listTranscripts(env.DB) : Promise.resolve(null)
	]);
	return {
		state,
		kept,
		canSwitch: can(locals.roles, 'captions.switch'),
		linksReady: !!env.LINK_SECRET,
		linkDays: CAPTION_LIMITS.linkDays
	};
};

export const actions: Actions = {
	switch: async ({ locals, request, url }) => {
		requireCan(locals, 'captions.switch', url);
		const on = (await request.formData()).get('on') === '1';
		await setCaptions(env.DB, personKey(locals), on);
		return { message: on ? 'Live captions are switched on.' : 'Live captions are switched off.' };
	},
	start: async ({ locals, request, url }) => {
		requireCan(locals, 'captions.run', url);
		const f = await request.formData();
		const r = await startRun(env.DB, env, personKey(locals), f.get('label'), f.get('keep') === '1');
		if (r.ok) return { message: 'Captions started.', run: r.run.id };
		return fail(409, {
			message:
				r.reason === 'off'
					? 'Live captions are switched off.'
					: 'Captions are already running. Stop them first, or use the running page.'
		});
	},
	stop: async ({ locals, request, url }) => {
		requireCan(locals, 'captions.run', url);
		const run = String((await request.formData()).get('run') ?? '');
		await endRun(env.DB, personKey(locals), run);
		return { message: 'Captions stopped.' };
	},
	keep: async ({ locals, request, url }) => {
		requireCan(locals, 'captions.run', url);
		const f = await request.formData();
		const ok = await setKeep(
			env.DB,
			personKey(locals),
			String(f.get('run') ?? ''),
			f.get('keep') === '1'
		);
		return ok ? { message: 'Saved.' } : fail(409, { message: 'There is no run to change.' });
	},
	links: async ({ locals, url }) => {
		requireCan(locals, 'captions.run', url);
		const by = personKey(locals);
		const [watch, obs] = await Promise.all([
			makeLink(env.DB, env.LINK_SECRET, 'watch', by),
			makeLink(env.DB, env.LINK_SECRET, 'obs', by)
		]);
		if (!watch || !obs) return fail(409, { message: 'Link sharing is not switched on yet.' });
		return {
			message: 'Links made.',
			links: {
				watch: `${url.origin}/captions/watch?t=${watch}`,
				obs: `${url.origin}/captions/obs?t=${obs}`
			}
		};
	},
	reset: async ({ locals, url }) => {
		requireCan(locals, 'captions.run', url);
		await resetLinks(env.DB, personKey(locals));
		return { message: 'Every earlier link has stopped working.' };
	},
	archive: async ({ locals, request, url }) => {
		requireCan(locals, 'captions.transcripts', url);
		const id = String((await request.formData()).get('id') ?? '');
		await archiveTranscript(env.DB, personKey(locals), id);
		return { message: 'Archived.' };
	}
};
