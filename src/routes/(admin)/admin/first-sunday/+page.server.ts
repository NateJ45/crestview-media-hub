// The First Sunday pack editor, one team at a time (?team=): save a draft, publish, bring an
// old copy back. Every load and action checks firstSunday.edit.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { PACK_PARTS, PACK_TEAMS, PART_MAX, isPackTeam, partsOf } from '#lib/first-sunday.js';
import {
	DOC_PROBLEM_WORDS,
	listRevisions,
	publish,
	restore,
	saveDraft
} from '#lib/server/documents.js';
import { packDoc } from '#lib/server/first-sunday.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

const teamOf = (url: URL) => {
	const t = url.searchParams.get('team');
	return isPackTeam(t) ? t : 'av';
};

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'firstSunday.edit', url);
	const team = teamOf(url);
	const doc = await packDoc(env.DB, team, rota);
	const revisions = await listRevisions(env.DB, doc.id);
	return {
		team,
		teams: PACK_TEAMS,
		doc: {
			title: doc.title,
			body: doc.body,
			parts: partsOf(doc.meta, team),
			status: doc.status,
			hasChanges: doc.hasChanges,
			updatedAt: doc.updatedAt,
			updatedBy: doc.updatedBy,
			publishedAt: doc.published?.at ?? null,
			publishedBy: doc.published?.by ?? null
		},
		revisions: revisions
			.slice(0, 20)
			.map((r) => ({ id: r.id, action: r.action, note: r.note, by: r.editedBy, at: r.editedAt }))
	};
};

// The team travels in the form: an action's address (?/save) drops the page's ?team=.
async function docFor(locals: App.Locals, url: URL, request: Request) {
	const who = requireCan(locals, 'firstSunday.edit', url);
	const f = await request.formData();
	const t = f.get('team');
	if (!isPackTeam(t)) return { who, f, doc: null };
	return { who, f, team: t, doc: await packDoc(env.DB, t, who.rota) };
}

const noTeam = () => fail(400, { ok: false, message: 'Pick a team first.' });
const refused = (problem: keyof typeof DOC_PROBLEM_WORDS) =>
	fail(problem === 'conflict' ? 409 : 400, { ok: false, message: DOC_PROBLEM_WORDS[problem] });

export const actions: Actions = {
	save: async ({ locals, url, request }) => {
		const { who, f, doc } = await docFor(locals, url, request);
		if (!doc) return noTeam();
		const parts = Object.fromEntries(
			PACK_PARTS.map(({ id }) => [id, String(f.get(id) ?? '').trim()])
		);
		if (Object.values(parts).some((v) => v.length > PART_MAX))
			return fail(400, { ok: false, message: `Keep each part under ${PART_MAX} characters.` });
		const r = await saveDraft(
			env.DB,
			doc.id,
			{
				title: String(f.get('title') ?? ''),
				body: String(f.get('body') ?? ''),
				meta: { parts },
				note: String(f.get('note') ?? '').slice(0, 200),
				expectedUpdatedAt: String(f.get('updatedAt') ?? '') || undefined
			},
			who.rota
		);
		if (!r.ok) return refused(r.problem);
		return { ok: true, message: 'Saved. Newcomers see it once you publish.' };
	},
	publish: async ({ locals, url, request }) => {
		const { who, doc } = await docFor(locals, url, request);
		if (!doc) return noTeam();
		const r = await publish(env.DB, doc.id, who.rota);
		if (!r.ok) return refused(r.problem);
		return { ok: true, message: 'Published. Newcomers see this pack now.' };
	},
	restore: async ({ locals, url, request }) => {
		const { who, f, doc } = await docFor(locals, url, request);
		if (!doc) return noTeam();
		const r = await restore(env.DB, doc.id, Number(f.get('revision')), who.rota);
		if (!r.ok) return refused(r.problem);
		return { ok: true, message: 'Brought back as the working copy. Publish it to make it live.' };
	}
};
