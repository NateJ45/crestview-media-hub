// Sunday prep's needs (step 11: moved from /admin/prep to the service page's Files): add or change
// a need, waiting / in / not needed, remove and put back, and "Add the usual four". One set of
// functions, spread into the service page as `prepSave`, `prepStatus`, ... and into the old
// /admin/prep address under its old names (a tab left open on the old build posts there). Hub
// only: nothing is emailed or pushed. Every action checks `prep.manage` itself. The need is named
// by `?id=` in the action's address, as the old page did.
import { fail } from '@sveltejs/kit';
import type { Actions, RequestEvent } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { PREP_PROBLEM_WORDS, type NeedStatus } from '#lib/prep.js';
import { addDays, todayIso } from './db.js';
import { requireCan } from './guards.js';
import { addUsualNeeds, archiveNeed, restoreNeed, saveNeed, setNeedStatus } from './prep.js';

const need = (e: RequestEvent) => requireCan(e.locals, 'prep.manage', e.url);
const idOf = (e: RequestEvent) => e.url.searchParams.get('id') ?? '';

async function save(e: RequestEvent) {
	const { rota } = need(e);
	const f = await e.request.formData();
	const raw = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
	const r = await saveNeed(env.DB, idOf(e), raw, rota);
	if (!r.ok) return fail(400, { message: PREP_PROBLEM_WORDS[r.problem], values: raw });
	return { saved: r.value.id };
}

async function status(e: RequestEvent) {
	const { rota } = need(e);
	const to = (e.url.searchParams.get('to') ?? '') as NeedStatus;
	const ok = await setNeedStatus(env.DB, idOf(e), to, rota);
	if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
	return { changed: to };
}

async function archive(e: RequestEvent) {
	const { rota } = need(e);
	const ok = await archiveNeed(env.DB, idOf(e), rota);
	if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
	return { archived: true };
}

async function restore(e: RequestEvent) {
	const { rota } = need(e);
	const ok = await restoreNeed(env.DB, idOf(e), rota);
	if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
	return { restored: true };
}

async function usual(e: RequestEvent) {
	const { rota } = need(e);
	const f = await e.request.formData();
	const sunday = String(f.get('sunday') ?? '');
	if (!/^\d{4}-\d{2}-\d{2}$/.test(sunday) || sunday < addDays(todayIso(), -7))
		return fail(400, { message: PREP_PROBLEM_WORDS.sunday });
	const added = await addUsualNeeds(
		env.DB,
		sunday,
		String(f.get('service') ?? '').slice(0, 40),
		rota
	);
	return { added };
}

/** The names /admin/prep always had. */
export const prepNeedActions = { save, status, archive, restore, usual } as Actions;

/** The names the service page uses (`archive`, `status` and `save` are taken there). */
export const prepActionsForServicePage = {
	prepSave: save,
	prepStatus: status,
	prepArchive: archive,
	prepRestore: restore,
	prepUsual: usual
} as Actions;
