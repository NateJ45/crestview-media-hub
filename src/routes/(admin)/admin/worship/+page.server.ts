// Worship documents: what came in from the planner's Wednesday email over the last five weeks,
// per Sunday. Church staff and the team may read (worship.read); coordinators fix a wrong file
// (worship.manage): archive or bring back, move to another Sunday, service or kind, read again,
// read every file again, and add a file by hand (the week the email did not arrive).
// Every action checks the capability itself (layout guards do not cover form actions).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import {
	docsSince,
	fileOf,
	moveWorshipDoc,
	rereadWorshipDoc,
	rereadWorshipDocs,
	WORSHIP_AI_BULK,
	setWorshipStatus,
	uploadWorshipDoc,
	WORSHIP_LIMITS,
	WORSHIP_MIMES,
	extOf,
	safeFileName
} from '#lib/server/worship-docs.js';
import { orderAiFor, setWorshipAi, worshipAiState } from '#lib/server/worship-ai.js';
import { loadOrderAlerts, markWorshipChecked } from '#lib/server/worship-watch.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'worship.read', url);
	const docs = await docsSince(env.DB, addDays(todayIso(), -35));
	const sundays = [...new Set(docs.map((d) => d.sunday))];
	// The early warning about the coming day's order, for the people who can act on it.
	const alerts = can(locals.roles, 'worship.manage') ? await loadOrderAlerts(env.DB) : [];
	return {
		alerts: alerts.map((a) => ({ title: a.title, detail: a.detail, docId: a.docId ?? null })),
		// The AI reader's switch: only for the people who may switch it (worship.ai, admins).
		ai: can(locals.roles, 'worship.ai') ? await worshipAiState(env.DB, env) : null,
		sundays: sundays.map((sunday) => ({
			sunday,
			files: docs
				.filter((d) => d.sunday === sunday)
				.map((d) => ({
					...fileOf(d),
					read: d.parsed
						? d.parsed.type === 'order'
							? d.parsed.readBy === 'ai'
								? `${d.parsed.items.length} items read by AI, check them`
								: `${d.parsed.items.length} items read`
							: `${d.parsed.rows.length} rows read`
						: null,
					words: !!d.text,
					// A coordinator pressed "Looks right" since it was last read.
					checkedBy: d.checkedBy,
					// The early warning is about this file: the menu offers "Looks right".
					alert: alerts.some((a) => a.docId === d.id),
					updatedAt: d.updatedAt,
					updatedBy: d.updatedBy
				}))
		}))
	};
};

const by = (w: ReturnType<typeof requireCan>) => w.rota || w.user.name || 'Coordinator';
const idOf = (f: FormData) => String(f.get('id') ?? '').slice(0, 64);

export const actions: Actions = {
	archive: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const ok = await setWorshipStatus(env.DB, idOf(await request.formData()), 'archived', by(w));
		return ok
			? { done: 'Archived. It no longer shows on This Sunday.' }
			: fail(404, { problem: 'That file is not here any more.' });
	},
	unarchive: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const ok = await setWorshipStatus(env.DB, idOf(await request.formData()), 'active', by(w));
		return ok
			? { done: 'Back on This Sunday.' }
			: fail(404, { problem: 'That file is not here any more.' });
	},
	move: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const f = await request.formData();
		const r = await moveWorshipDoc(
			env.DB,
			env.MEDIA,
			idOf(f),
			{
				sunday: String(f.get('sunday') ?? ''),
				service: String(f.get('service') ?? ''),
				kind: String(f.get('kind') ?? '')
			},
			by(w),
			new Date(),
			await orderAiFor(env, env.DB)
		);
		if (r === 'not_found') return fail(404, { problem: 'That file is not here any more.' });
		if (r === 'invalid')
			return fail(400, { problem: 'Pick a date, a service and what the file is.' });
		return { done: 'Moved.' };
	},
	reread: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const r = await rereadWorshipDoc(
			env.DB,
			env.MEDIA,
			idOf(await request.formData()),
			by(w),
			new Date(),
			await orderAiFor(env, env.DB)
		);
		if (r === 'not_found') return fail(404, { problem: 'That file is not here any more.' });
		if (r === 'missing')
			return fail(409, { problem: 'The stored file is missing. Ask Nathan to import it again.' });
		return { done: 'Read again.' };
	},
	// "Looks right": the early warning about how this file read can rest (worship-watch.ts).
	checked: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const ok = await markWorshipChecked(env.DB, idOf(await request.formData()), by(w));
		return ok
			? { done: 'Marked as looked at. It will ask again if the file is read again or replaced.' }
			: fail(404, { problem: 'That file is not here any more.' });
	},
	rereadAll: async ({ locals, url }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const n = await rereadWorshipDocs(
			env.DB,
			env.MEDIA,
			addDays(todayIso(), -35),
			by(w),
			new Date(),
			await orderAiFor(env, env.DB, { max: WORSHIP_AI_BULK })
		);
		return { done: n === 1 ? 'One file read again.' : `${n} files read again.` };
	},
	upload: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const f = await request.formData();
		const file = f.get('file');
		if (!(file instanceof File) || !file.size)
			return fail(400, { problem: 'Choose the file first.' });
		const fileName = safeFileName(file.name);
		if (!WORSHIP_MIMES[extOf(fileName)])
			return fail(400, { problem: 'That needs to be a PDF or a Word file.' });
		if (file.size > WORSHIP_LIMITS.fileBytes)
			return fail(400, { problem: 'That file is too big. The limit is 10 MB.' });
		const r = await uploadWorshipDoc(
			env.DB,
			env.MEDIA,
			{
				fileName,
				bytes: new Uint8Array(await file.arrayBuffer()),
				sunday: String(f.get('sunday') ?? ''),
				service: String(f.get('service') ?? ''),
				kind: String(f.get('kind') ?? '')
			},
			by(w),
			new Date(),
			await orderAiFor(env, env.DB)
		);
		if (!r.ok)
			return fail(400, {
				problem:
					r.message === 'sunday'
						? 'That date does not read as a date.'
						: 'That file could not be stored. Check it is a PDF or a Word file.'
			});
		const what = r.parsed ? 'Its items were read.' : r.text ? 'Its words were read.' : '';
		return {
			done: `${r.replaced ? 'Replaced' : 'Added'} for Sunday ${r.sunday}, ${r.service}. ${
				what || 'Its words could not be read, so the order page shows the file itself.'
			}`
		};
	},
	// The AI reader's switch (worship.ai, admins): its own, apart from the search AI switches.
	ai: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.ai', url);
		const on = (await request.formData()).get('on') === '1';
		await setWorshipAi(env.DB, on, by(w));
		return { done: on ? 'The AI reader is switched on.' : 'The AI reader is switched off.' };
	}
};
