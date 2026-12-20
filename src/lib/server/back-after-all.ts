// "I can make it after all" (UI unity wave 2.1, decision 1): someone who sent "I can't make it"
// takes their job back, only while it is still open.
//
// - The slot is written ONLY through the Sheet's setSlot with expected '' (a job someone else
//   took meanwhile is refused, never overwritten). setSlot is a leaders' action in the Sheet, so
//   it is sent in the name of the first leader in Setup C10, exactly as a yes to a cover ask is
//   sent in the name of the leader who asked; the hub's audit row keeps who really pressed it.
// - They are un-marked away through the existing setAway (their own row, their own name).
// - Nobody is emailed. The leaders see a "Needs you" row (`backForQueue`).
// - The decline is kept and stamped `returned_at` (migration 0132): nothing is deleted.
// - It is also "I'll be there" for those jobs (D1 only).
import { specialOver } from '#lib/service-day.js';
import { backWords } from '#lib/cant-words.js';
import { jobName } from '#lib/catalog.js';
import { NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';
import { JOBS, dayDate, longDate } from '#lib/team.js';
import { heldWordsOn } from '#lib/service-words.js';
import { bySlotOn, isSlotKey } from '#lib/slots.js';
import { storeConfirmation, heldSlots } from './confirmations.js';
import { audit, getMeta, getService, listPeople } from './db.js';
import { coordinatorNames } from './newcomer.js';
import { withdrawSuggested } from './requests.js';
import { callAction } from './sheet.js';
import { refusalWords, setAway, type Deps, type Outcome } from './team-actions.js';

/** The jobs this person handed back on a row and has not taken back, latest decline per job. */
async function handedBack(db: D1Database, rota: string, serviceId: string): Promise<SlotKey[]> {
	const { results } = await db
		.prepare(
			`SELECT slot, returned_at FROM declines WHERE person = ? AND service_id = ? ORDER BY at`
		)
		.bind(rota, serviceId)
		.all<{ slot: string; returned_at: string | null }>();
	const latest = new Map<string, string | null>();
	for (const r of results) latest.set(r.slot, r.returned_at);
	return [...latest]
		.filter(([slot, back]) => !back && isSlotKey(slot))
		.map(([slot]) => slot as SlotKey);
}

const stamp = (db: D1Database, rota: string, id: string, slot: SlotKey, at: string | null) =>
	db
		.prepare(
			at
				? `UPDATE declines SET returned_at = ?1 WHERE person = ?2 AND service_id = ?3 AND slot = ?4
				   AND returned_at IS NULL`
				: `UPDATE declines SET returned_at = ?1 WHERE person = ?2 AND service_id = ?3 AND slot = ?4`
		)
		.bind(at, rota, id, slot)
		.run();

/**
 * Take back the jobs `rota` handed back on row `id`. The person is always the signed-in one.
 * Only jobs still open are written; a job someone has taken stays theirs.
 */
export async function backAfterAll(
	d: Deps,
	rota: string,
	id: string,
	today: string,
	now = new Date().toISOString()
): Promise<Outcome> {
	const s = await getService(d.db, id);
	if (!s) return { ok: false, message: 'That service is no longer on the rota.' };
	if (s.date < today || specialOver(new Date(now), s))
		return { ok: false, message: 'That service has already happened.' };
	const mine = await handedBack(d.db, rota, id);
	if (!mine.length) {
		return { ok: false, message: 'That is not a Sunday you handed back, so nothing was changed.' };
	}
	const open = mine.filter((k) => s.slots[k] === '');
	if (!open.length) {
		const who = mine.map((k) => s.slots[k]).find((v) => v && v !== NOT_NEEDED && v !== rota);
		return {
			ok: false,
			message: who
				? 'Someone is covering that now, so nothing was changed. Thank you for offering.'
				: 'That job is not open any more, so nothing was changed. Ask a leader if you can help.'
		};
	}
	const [meta, people] = await Promise.all([getMeta(d.db), listPeople(d.db)]);
	const [leader] = coordinatorNames(meta?.setup?.coordinators, people);
	if (!leader) {
		return {
			ok: false,
			message: "We couldn't put you back from here. Tell a leader and they will do it."
		};
	}

	// Claim first, so a double tap or a second tab writes once.
	const claimed: SlotKey[] = [];
	for (const k of open) {
		const r = await stamp(d.db, rota, id, k, now);
		if (r.meta.changes) claimed.push(k);
	}
	if (!claimed.length) return { ok: false, message: 'That is being saved. Give it a moment.' };
	const release = (slots: SlotKey[]) =>
		Promise.all(slots.map((k) => stamp(d.db, rota, id, k, null)));

	// Un-mark away first: if the job turns out to be taken, "not away" is still true and harmless.
	if (s.away.includes(rota)) {
		const away = await setAway({ ...d, refresh: undefined }, rota, id, false, today);
		if (!away.ok) {
			await release(claimed);
			return { ok: false, message: away.message };
		}
	}

	const filled: SlotKey[] = [];
	let refusal = '';
	for (const k of claimed) {
		const res = await callAction(d.sheet, {
			action: 'setSlot',
			by: leader,
			id,
			slot: k,
			value: rota,
			expected: ''
		});
		if (res.ok) filled.push(k);
		else {
			await release([k]);
			refusal =
				res.reason === 'stale'
					? 'Someone has taken that job now, so it stays with them. Thank you for offering.'
					: refusalWords(res);
		}
	}
	await audit(d.db, rota, 'backAfterAll', { id, slots: filled, ok: filled.length > 0 });
	if (!filled.length) return { ok: false, message: refusal || 'Nothing was changed.' };
	// They have answered for themselves now: the leaders hear they are back, whoever wrote the no down.
	await d.db
		.prepare(
			`UPDATE declines SET recorded_by = NULL WHERE person = ?1 AND service_id = ?2 AND returned_at = ?3`
		)
		.bind(rota, id, now)
		.run();

	// Whoever they suggested is not needed now: an open ask closes, and its link says so.
	const asked = await withdrawSuggested(d.db, rota, id, filled, now);

	// Coming back is also "I'll be there" for it. The mirror may not show the job until the next
	// sync, so the slots are put together by hand.
	const held = heldSlots(s, rota).split(',').filter(Boolean);
	await storeConfirmation(d.db, rota, id, [...new Set([...held, ...filled])].sort().join(','));
	try {
		await d.refresh?.();
	} catch (e) {
		console.error('refresh after back-after-all failed', e);
	}
	const jobs = heldWordsOn(
		filled.toSorted(bySlotOn(s.date)).map((k) => JOBS[k]),
		s
	);
	return {
		ok: true,
		message: `You're back on ${jobs} on ${longDate(s.date)}. The leaders can see it in the hub. ${backWords(asked) || 'Nobody is emailed.'}`
	};
}

export interface BackRow {
	person: string;
	date: string;
	/** "Sun, Dec 14" */
	day: string;
	/** "Camera" */
	job: string;
}

/**
 * For the leaders' "Needs you": people who took a handed-back job back in the last week, for a
 * Sunday still ahead, soonest first. Names, so only for a reader with `rota.read`.
 */
export async function backForQueue(
	db: D1Database,
	today: string,
	now = new Date().toISOString()
): Promise<BackRow[]> {
	const since = new Date(Date.parse(now) - 7 * 864e5).toISOString();
	const { results } = await db
		.prepare(
			`SELECT d.person, d.slot, s.date FROM declines d JOIN services s ON s.id = d.service_id
			 WHERE d.returned_at IS NOT NULL AND d.recorded_by IS NULL AND d.returned_at >= ?
			   AND s.date >= ?
			 ORDER BY s.date, d.returned_at`
		)
		.bind(since, today)
		.all<{ person: string; slot: string; date: string }>();
	return results
		.filter((r) => isSlotKey(r.slot))
		.map((r) => ({
			person: r.person,
			date: r.date,
			day: dayDate(r.date),
			job: jobName(JOBS[r.slot as SlotKey].role)
		}));
}
