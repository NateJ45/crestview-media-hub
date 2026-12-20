// What a leader does to a worship file (step 11: moved from /admin/worship): archive, bring back,
// move to another date, service or kind, read again, "Looks right", and "Add a file" by hand.
// One set of functions, spread into the routes that offer them: the service page's Files and
// Switches (as `fileArchive` and so on), and the old /admin/worship address (under the old names,
// so a tab left open on the old build still posts there). Every action checks `worship.manage`
// itself (layout guards do not cover form actions). The answers keep their old shape: `done` on
// success, `problem` on a refusal. The person is always `locals.rota`, never a field.
import { fail } from '@sveltejs/kit';
import type { Actions, RequestEvent } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from './guards.js';
import { longDate } from '#lib/team.js';
import { markWorshipChecked } from './worship-watch.js';
import { orderAiFor } from './worship-ai.js';
import {
	extOf,
	moveWorshipDoc,
	rereadWorshipDoc,
	safeFileName,
	setWorshipStatus,
	uploadWorshipDoc,
	WORSHIP_LIMITS,
	WORSHIP_MIMES
} from './worship-docs.js';

type Who = ReturnType<typeof requireCan>;
const by = (w: Who) => w.rota || w.user.name || 'Leader';
const idOf = (f: FormData) => String(f.get('id') ?? '').slice(0, 64);
const GONE = 'That file is not here any more.';
const manage = (e: Pick<RequestEvent, 'locals' | 'url'>) =>
	requireCan(e.locals, 'worship.manage', e.url);

async function archive(e: RequestEvent) {
	const w = manage(e);
	const ok = await setWorshipStatus(env.DB, idOf(await e.request.formData()), 'archived', by(w));
	return ok
		? { done: 'Archived. It no longer shows on the service page.' }
		: fail(404, { problem: GONE });
}

async function unarchive(e: RequestEvent) {
	const w = manage(e);
	const ok = await setWorshipStatus(env.DB, idOf(await e.request.formData()), 'active', by(w));
	return ok ? { done: 'Back on the service page.' } : fail(404, { problem: GONE });
}

async function move(e: RequestEvent) {
	const w = manage(e);
	const f = await e.request.formData();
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
	if (r === 'not_found') return fail(404, { problem: GONE });
	if (r === 'invalid')
		return fail(400, { problem: 'Pick a date, a service and what the file is.' });
	return { done: 'Moved.' };
}

async function reread(e: RequestEvent) {
	const w = manage(e);
	const r = await rereadWorshipDoc(
		env.DB,
		env.MEDIA,
		idOf(await e.request.formData()),
		by(w),
		new Date(),
		await orderAiFor(env, env.DB)
	);
	if (r === 'not_found') return fail(404, { problem: GONE });
	if (r === 'missing')
		return fail(409, { problem: 'The stored file is missing. Ask Nathan to import it again.' });
	return { done: 'Read again.' };
}

/** "Looks right": the early warning about how this file read can rest (worship-watch.ts). */
async function checked(e: RequestEvent) {
	const w = manage(e);
	const ok = await markWorshipChecked(env.DB, idOf(await e.request.formData()), by(w));
	return ok
		? { done: 'Marked as looked at. It will ask again if the file is read again or replaced.' }
		: fail(404, { problem: GONE });
}

/** "Add a file" with the date in the form: the old /admin/worship upload, kept for an old tab. */
async function upload(e: RequestEvent) {
	const w = manage(e);
	const f = await e.request.formData();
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
					: r.message === 'service'
						? 'That service is not on that date. Pick the date and the service again.'
						: 'That file could not be stored. Check it is a PDF or a Word file.'
		});
	const what = r.parsed ? 'Its items were read.' : r.text ? 'Its words were read.' : '';
	return {
		done: `${r.replaced ? 'Replaced' : 'Added'} for ${longDate(r.sunday)}, ${r.title}. ${
			what || 'Its words could not be read, so the order page shows the file itself.'
		}`
	};
}

/** The old names, for /admin/worship (a tab left open on the old build posts to these). */
export const worshipFileActions = { archive, unarchive, move, reread, checked, upload } as Actions;

/** The names the service page and Switches use, where `archive`, `move` and the rest are taken. */
export const fileActions = {
	fileArchive: archive,
	fileUnarchive: unarchive,
	fileMove: move,
	fileReread: reread,
	fileChecked: checked
} as Actions;
