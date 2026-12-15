// The band desk's Setup (docs/REFERENCE.md "Worship band rota"): the usual band for each kind of
// service (seats per position, optional or not) and the usual call time and rehearsal words per
// kind. The positions themselves are the Worship jobs in Rota setup > Jobs. `band.manage` on every
// load and action; dark behind `bandRota`.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { SERVICE_KINDS, isServiceKind, type TemplateRow } from '#lib/band.js';
import {
	getKindDefaults,
	listPositions,
	listTemplate,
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
	// One Save per kind-of-service card: the seats for every position and the usual words, both
	// through the same guarded writers (saveTemplate, setKindDefaults), seats first.
	saveKind: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const kind = text(f, 'kind');
		if (!isServiceKind(kind)) return fail(400, { message: 'That kind of service is not there.' });
		const by = bandBy(w);
		const rows: TemplateRow[] = (await listPositions(env.DB)).map((p) => ({
			positionId: p.id,
			needed: Number.parseInt(text(f, `needed_${p.id}`) || '0', 10),
			optional: f.has(`optional_${p.id}`)
		}));
		const r = await saveTemplate(env.DB, { kind, rows, by });
		if (!r.ok) return fail(400, { message: 'Seats are a number from 0 to 8.' });
		await setKindDefaults(env.DB, {
			kind,
			callTime: text(f, 'callTime'),
			rehearsal: text(f, 'rehearsal'),
			by
		});
		return { kind, message: 'Saved. A service opened from now on gets these seats and words.' };
	}
} satisfies Actions;
