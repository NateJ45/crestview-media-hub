// The choir list (docs/REFERENCE.md "Choir"): who is in the choir, kept by worship leaders. The
// choir has no rota and no data, so this is only a list; the choir emails (server/choir-mail.ts)
// read it. It was /admin/worship/band/choir; the screen is now the Choir view of /my/team/people
// (`ChoirDesk`), and the old address forwards there and still exports `choirActions` for a tab left
// open on the old build. `choir.manage` (a worship lead, an admin) on every read and write. Always
// on like the band sign-ups: building the list never waits for the band switch, only the emails do.
// People are picked behind opaque keys and shown as first name and last initial; nothing here reads
// or shows an address.
import { env } from 'cloudflare:workers';
import { fail, type Actions } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import {
	addChoirMember,
	choirLines,
	choirMemberOf,
	choirSundays,
	choirPicks,
	endChoirMember,
	type ChoirResult
} from '#lib/server/choir.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { recordChoir } from '#lib/server/recorded-answers.js';

const salt = () => env.BETTER_AUTH_SECRET ?? '';

/** The choir for someone with `choir.manage`, else null (left out of the page's data on the server). */
export async function choirDesk(locals: App.Locals) {
	if (!can(locals.roles, 'choir.manage')) return null;
	// The next four Sundays (the church's today onward): who can sing, by first name and last initial.
	const today = todayIso();
	const first = addDays(today, (7 - new Date(`${today}T12:00:00Z`).getUTCDay()) % 7);
	const [members, picks, sundays] = await Promise.all([
		choirLines(env.DB, salt()),
		choirPicks(env.DB, salt()),
		choirSundays(
			env.DB,
			[0, 7, 14, 21].map((n) => addDays(first, n)),
			salt(),
			personKey(locals)
		)
	]);
	return { members, picks, sundays };
}

export type ChoirDesk = NonNullable<Awaited<ReturnType<typeof choirDesk>>>;

const refusal = (r: Extract<ChoirResult, { ok: false }>) =>
	fail(r.reason === 'forbidden' ? 403 : r.reason === 'unknown' ? 400 : 409, {
		message:
			r.reason === 'unknown'
				? 'Pick a name from the list.'
				: r.reason === 'stale'
					? 'Someone changed that just now. The page shows what is there now.'
					: 'Only worship leaders can change the choir list.'
	});

type Event = Parameters<Actions[string]>[0];

const add = async ({ request, locals, url }: Event) => {
	const w = requireCan(locals, 'choir.manage', url);
	const key = (await request.formData()).get('person');
	const r = await addChoirMember(env.DB, {
		roles: locals.roles,
		key,
		salt: salt(),
		by: w.rota || personKey(locals)
	});
	if (!r.ok) return refusal(r);
	return { message: r.changed ? 'Added to the choir list.' : 'They are on the list already.' };
};

// An answer somebody gave this leader, or Undo of one (recorded-answers.ts). Nobody is messaged.
const record = async ({ request, locals, url }: Event) => {
	requireCan(locals, 'choir.manage', url);
	const f = await request.formData();
	const answer = String(f.get('answer') ?? '');
	if (answer !== 'yes' && answer !== 'no' && answer !== 'undo')
		return fail(400, { message: 'Pick an answer.' });
	const person = await choirMemberOf(env.DB, salt(), f.get('person'));
	if (!person) return fail(400, { message: 'Pick a name from the list.' });
	const r = await recordChoir(
		env.DB,
		{ date: String(f.get('date') ?? ''), person, answer, by: personKey(locals) },
		todayIso()
	);
	return r.ok ? { message: r.message } : fail(409, { message: r.message });
};

// Taken off, not deleted: adding them again brings them back.
const end = async ({ request, locals, url }: Event) => {
	const w = requireCan(locals, 'choir.manage', url);
	const key = (await request.formData()).get('person');
	const r = await endChoirMember(env.DB, {
		roles: locals.roles,
		key,
		salt: salt(),
		by: w.rota || personKey(locals)
	});
	if (!r.ok) return refusal(r);
	return { message: 'Taken off the choir list. Add them again any time.' };
};

/** The old address's action names, for /admin/worship/band/choir (a tab left open posts there). */
export const choirActions = { add, record, end } satisfies Actions;

/** The names on /my/team/people, where a page holds several desks' actions (distinct names). */
export const choirNewActions = {
	choirAdd: add,
	choirRecord: record,
	choirEnd: end
} satisfies Actions;
