// The band desk's Setup (docs/REFERENCE.md "Worship band rota"): the positions list (add, rename,
// reorder, archive; ids are permanent), the usual band for each kind of service (seats per
// position, optional or not) and the usual call time and rehearsal words per kind. `band.manage`
// on every load and action; dark behind `bandRota`.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { SERVICE_KINDS, isServiceKind, type TemplateRow } from '#lib/band.js';
import { todayIso } from '#lib/server/db.js';
import {
	archivePosition,
	getKindDefaults,
	listPositions,
	listTemplate,
	reorderPositions,
	savePosition,
	saveTemplate,
	setKindDefaults
} from '#lib/server/band-rota.js';
import { bandBy, requireBand } from '#lib/server/band-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	await requireBand(locals, url, 'band.manage');
	depends('band:data');
	const [positions, defaults, templates] = await Promise.all([
		listPositions(env.DB),
		getKindDefaults(env.DB),
		Promise.all(SERVICE_KINDS.map(async (k) => [k, await listTemplate(env.DB, k)] as const))
	]);
	return { positions, defaults, templates: Object.fromEntries(templates) };
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export const actions: Actions = {
	addPosition: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const r = await savePosition(env.DB, {
			name: text(f, 'name'),
			kind: text(f, 'kind'),
			by: bandBy(w)
		});
		if (!r.ok) return fail(400, { message: 'Give it a name of at least two letters and a kind.' });
		return { message: 'Position added. Give it seats under the kind of service that uses it.' };
	},
	editPosition: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const r = await savePosition(env.DB, {
			id: text(f, 'id'),
			name: text(f, 'name'),
			kind: text(f, 'kind'),
			by: bandBy(w)
		});
		if (!r.ok) return fail(400, { message: 'Give it a name of at least two letters.' });
		return { message: 'Saved.' };
	},
	movePosition: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const id = text(f, 'id');
		const dir = text(f, 'dir') === 'up' ? -1 : 1;
		const ids = (await listPositions(env.DB)).map((p) => p.id);
		const at = ids.indexOf(id);
		const to = at + dir;
		if (at < 0 || to < 0 || to >= ids.length) return { message: 'Already there.' };
		[ids[at], ids[to]] = [ids[to], ids[at]];
		await reorderPositions(env.DB, ids, bandBy(w));
		return { message: 'Moved.' };
	},
	archivePosition: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const r = await archivePosition(env.DB, {
			id: text(await request.formData(), 'id'),
			today: todayIso(),
			by: bandBy(w)
		});
		if (!r.ok)
			return fail(409, {
				message:
					r.reason === 'in-use'
						? 'Someone holds that seat on a coming service. Clear those seats first.'
						: 'That position is not there.'
			});
		return { message: 'Position put away. Its past seats keep their history.' };
	},
	// Seats for one kind of service: a number and an optional tick for every live position.
	template: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const kind = text(f, 'kind');
		if (!isServiceKind(kind)) return fail(400, { message: 'That kind of service is not there.' });
		const rows: TemplateRow[] = (await listPositions(env.DB)).map((p) => ({
			positionId: p.id,
			needed: Number.parseInt(text(f, `needed_${p.id}`) || '0', 10),
			optional: f.has(`optional_${p.id}`)
		}));
		const r = await saveTemplate(env.DB, { kind, rows, by: bandBy(w) });
		if (!r.ok) return fail(400, { message: 'Seats are a number from 0 to 8.' });
		return { message: 'Saved. A service opened from now on gets these seats.' };
	},
	defaults: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const kind = text(f, 'kind');
		if (!isServiceKind(kind)) return fail(400, { message: 'That kind of service is not there.' });
		await setKindDefaults(env.DB, {
			kind,
			callTime: text(f, 'callTime'),
			rehearsal: text(f, 'rehearsal'),
			by: bandBy(w)
		});
		return { message: 'Saved. A service opened from now on starts with these words.' };
	}
} satisfies Actions;
