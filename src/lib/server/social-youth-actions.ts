// The youth-only form actions, shared by the board (`/my/social`) and the post card
// (`/my/social/<id>`) routes so each is worded and guarded once. Each one needs the hub setting
// "Youth account" on (404 otherwise), refuses a card that is not a youth card, and checks its own
// capability: `social.youth.make` to ask for a check, `social.youth.approve` for the rest.
// The person is always `locals.rota`.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from './guards.js';
import { requireYouthOn } from './hub-settings.js';
import { getPost } from './social.js';
import {
	askForCheck,
	needsChange,
	setPeopleChecked,
	takeDown,
	type YouthWrite
} from './social-youth.js';
import { setPostPeople } from './youth-ok.js';
import { CHANGE_NOTE_MAX } from '#lib/social-youth.js';

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

const WORDS: Record<string, string> = {
	missing: 'That post is not on the board any more. Reload to see the latest.',
	'not-making': 'Only a post that is being made can ask for a check.',
	'not-waiting': 'That post is not waiting for a check.',
	'not-posted': 'Only a posted post can be marked as taken down.',
	stale: 'That is already marked.',
	note: `Add a short note (one line, up to ${CHANGE_NOTE_MAX} letters) on what to change.`,
	reason: 'Pick why it came down.',
	ended: 'Someone picked is no longer on the OK to post list. Reload and pick again.'
};
const bad = (r: Extract<YouthWrite, { ok: false }>) =>
	fail(400, { message: WORDS[r.problem] ?? 'That did not save. Try again.' });

/** A youth card asked for, or a 400-style miss (never a Main card). */
async function youthCard(id: string) {
	const p = await getPost(env.DB, id);
	return p?.account === 'youth' ? p : null;
}

export const youthActions = {
	/** "Ask for a check": a Being made card, by anyone who can make. */
	askCheck: async (locals: App.Locals, url: URL, id: string) => {
		await requireYouthOn(env.DB);
		const { rota } = requireCan(locals, 'social.youth.make', url);
		const r = await askForCheck(env.DB, id, rota);
		return r.ok ? { checkAsked: true } : bad(r);
	},
	/** "Needs a change" with a short note: approvers. */
	needsChange: async (locals: App.Locals, url: URL, id: string, f: FormData) => {
		await requireYouthOn(env.DB);
		const { rota } = requireCan(locals, 'social.youth.approve', url);
		const r = await needsChange(env.DB, id, text(f, 'note'), rota);
		return r.ok ? { changeAsked: true } : bad(r);
	},
	/** "People checked" tick: approvers. */
	peopleChecked: async (locals: App.Locals, url: URL, id: string, f: FormData) => {
		await requireYouthOn(env.DB);
		const { rota } = requireCan(locals, 'social.youth.approve', url);
		const r = await setPeopleChecked(env.DB, id, f.get('on') === 'on', rota);
		return r.ok ? { peopleChecked: true } : bad(r);
	},
	/** Who can be recognised, from the OK-to-post list: approvers. */
	okPeople: async (locals: App.Locals, url: URL, id: string, f: FormData) => {
		await requireYouthOn(env.DB);
		const { rota } = requireCan(locals, 'social.youth.approve', url);
		const r = await setPostPeople(env.DB, id, f.getAll('ok').map(String), rota);
		return r.ok ? { peopleSaved: true } : fail(400, { message: WORDS[r.problem] });
	},
	/** "Taken down": approvers, Posted cards only. */
	takeDown: async (locals: App.Locals, url: URL, id: string, f: FormData) => {
		await requireYouthOn(env.DB);
		const { rota } = requireCan(locals, 'social.youth.approve', url);
		if (!(await youthCard(id))) return fail(400, { message: WORDS.missing });
		const r = await takeDown(env.DB, id, text(f, 'reason'), rota);
		return r.ok ? { takenDown: true } : bad(r);
	}
};
