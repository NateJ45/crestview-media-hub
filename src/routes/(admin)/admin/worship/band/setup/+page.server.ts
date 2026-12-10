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

interface PositionEdit {
	id: string;
	name: string;
	kind: string;
	wasName: string;
	wasKind: string;
}

/** A JSON list from a form field; anything else is an empty list. */
function parseList<T>(v: FormDataEntryValue | null): T[] {
	try {
		const x = JSON.parse(String(v ?? '[]'));
		return Array.isArray(x) ? (x.slice(0, 100) as T[]) : [];
	} catch {
		return [];
	}
}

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
	// One Save for the whole Positions card: only the rows that changed come in (name and kind,
	// with what the person saw as `was`), the order if it moved and the ones put away. Each goes
	// through the same guarded writers as before; a row the leader no longer sees as it was, or
	// that cannot be put away, comes back by id and the rest still lands.
	savePositions: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const by = bandBy(w);
		const edits = parseList<PositionEdit>(f.get('edits'));
		const order = parseList<string>(f.get('order')).filter((x) => typeof x === 'string');
		const away = parseList<string>(f.get('away')).filter((x) => typeof x === 'string');
		const problems: Record<string, string> = {};
		const live = await listPositions(env.DB);
		const byId = new Map(live.map((p) => [p.id, p]));
		for (const e of edits) {
			const cur = byId.get(String(e.id));
			if (!cur) {
				problems[String(e.id)] = 'That position is not there any more.';
				continue;
			}
			if (cur.name !== e.wasName || cur.kind !== e.wasKind) {
				problems[cur.id] =
					`Someone changed this while you were editing. It now reads "${cur.name}". Reload to see it.`;
				continue;
			}
			const r = await savePosition(env.DB, {
				id: cur.id,
				name: String(e.name ?? ''),
				kind: String(e.kind ?? ''),
				by
			});
			if (!r.ok) problems[cur.id] = 'Give it a name of at least two letters.';
		}
		for (const id of away) {
			const r = await archivePosition(env.DB, { id, today: todayIso(), by });
			if (!r.ok)
				problems[id] =
					r.reason === 'in-use'
						? 'Someone holds that seat on a coming service. Clear those seats first.'
						: 'That position is not there.';
		}
		if (order.length) await reorderPositions(env.DB, order, by);
		const bad = Object.keys(problems).length;
		return {
			problems,
			message: bad
				? 'Saved the rest. Look at the rows marked.'
				: 'Saved. Changes reach a service opened from now on.'
		};
	},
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
