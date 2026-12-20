// The Notes and files tab's actions (slice 4): a team's note, and "Add a file". The route spreads
// this object beside `times-actions.ts`. The team is checked on the server from the person's
// roles, never from the form: a leader of another team gets the same plain 404 as anyone else.
// "Add a file" is the existing `uploadWorshipDoc`, for this date, behind `worship.manage`.
import { error, fail } from '@sveltejs/kit';
import type { Actions } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import type { AnyRole } from '#lib/capabilities.js';
import type { PageTeam } from '#lib/service-page.js';
import { longDate } from '#lib/team.js';
import { requireCan } from '../guards.js';
import { setNote, type NotesTeam } from '../service-notes.js';
import { orderAiFor } from '../worship-ai.js';
import {
	extOf,
	safeFileName,
	uploadWorshipDoc,
	WORSHIP_LIMITS,
	WORSHIP_MIMES
} from '../worship-docs.js';
import { fileActions } from '../worship-file-actions.js';
import { prepActionsForServicePage } from '../prep-need-actions.js';
import { mayEditNote } from './files.js';

export const STALE_NOTE =
	'That changed while you were looking. The new note is showing: try again.';

const PAGE_OF: Record<NotesTeam, PageTeam> = { av: 'av', worship: 'band', creative: 'creative' };

export type NoteOutcome =
	{ ok: true; message: string } | { ok: false; status: 404 | 400 | 409; message: string };

/**
 * The guarded write behind the note form (pure of the request, so it is tested directly). A person
 * who leads another team is refused as if the page were not there.
 */
export async function applyNote(
	db: D1Database,
	roles: readonly AnyRole[],
	by: string,
	i: { team: string; serviceId: string; note: string; version: number }
): Promise<NoteOutcome> {
	if (i.team !== 'av' && i.team !== 'creative' && i.team !== 'worship')
		return { ok: false, status: 404, message: 'Not found' };
	if (!mayEditNote(roles, PAGE_OF[i.team])) return { ok: false, status: 404, message: 'Not found' };
	const r = await setNote(db, {
		serviceId: i.serviceId,
		team: i.team,
		note: i.note,
		version: i.version,
		by
	});
	if (r.ok) return { ok: true, message: i.note.trim() ? 'Saved.' : 'Note cleared.' };
	if (r.reason === 'stale') return { ok: false, status: 409, message: STALE_NOTE };
	if (r.reason === 'no-service')
		return { ok: false, status: 400, message: 'That service is not there.' };
	return { ok: false, status: 400, message: 'Keep the note to 500 characters.' };
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const filesActions: Actions = {
	note: async ({ request, locals, url }) => {
		const w = requireCan(locals, 'service.read', url);
		const f = await request.formData();
		const out = await applyNote(env.DB, locals.roles, w.rota || w.user.name || 'Leader', {
			team: text(f, 'team'),
			serviceId: text(f, 'serviceId'),
			note: text(f, 'note'),
			version: Number(text(f, 'version')) || 0
		});
		if (out.ok) return { message: out.message };
		if (out.status === 404) error(404, 'Not found');
		return fail(out.status, { message: out.message });
	},
	// The same upload as /admin/worship, for the date on this page.
	addFile: async ({ request, locals, url, params }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const f = await request.formData();
		const file = f.get('file');
		if (!(file instanceof File) || !file.size)
			return fail(400, { message: 'Choose the file first.' });
		const fileName = safeFileName(file.name);
		if (!WORSHIP_MIMES[extOf(fileName)])
			return fail(400, { message: 'That needs to be a PDF or a Word file.' });
		if (file.size > WORSHIP_LIMITS.fileBytes)
			return fail(400, { message: 'That file is too big. The limit is 10 MB.' });
		const r = await uploadWorshipDoc(
			env.DB,
			env.MEDIA,
			{
				fileName,
				bytes: new Uint8Array(await file.arrayBuffer()),
				sunday: params.date ?? '',
				service: text(f, 'service'),
				kind: text(f, 'kind')
			},
			w.rota || w.user.name || 'Leader',
			new Date(),
			await orderAiFor(env, env.DB)
		);
		if (!r.ok && r.message === 'service')
			return fail(400, { message: 'That service is not on this date any more. Pick again.' });
		if (!r.ok)
			return fail(400, {
				message: 'That file could not be stored. Check it is a PDF or a Word file.'
			});
		return {
			message: `${r.replaced ? 'Replaced' : 'Added'} for ${longDate(r.sunday)}, ${r.title}.`
		};
	},
	// Step 11: what /admin/worship and /admin/prep did, for the date on this page. Each action checks
	// its own capability (worship.manage, prep.manage); the file or need is named by its id.
	...fileActions,
	...prepActionsForServicePage
};
