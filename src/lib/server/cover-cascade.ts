// "Ask in turn": the hub asks the people who could cover an open job one after another
// (docs/REFERENCE.md "Finding cover"). Built on the existing ask, never beside it:
// - each step IS an ask (`askToCover`): one open ask per slot, the claim, the 48-hour rules'
//   shorter cousin, and a yes that fills the slot only through `answerRequest` (setSlot with
//   expected '' and `by` = the coordinator who started the cascade);
// - it moves only from the 5-minute pull (`runCascades`) and the answer action
//   (`advanceSlot`), each move one guarded write that names the step it is leaving, so a retry
//   never skips a person or asks two at once;
// - in the hub only: no email, nothing to the Sheet, and off unless the hub setting is on.
import { isSlotKey } from '#lib/slots.js';
import { askExpiry, daysUntil, mayAskNow, waitHours } from '#lib/cover-cascade.js';
import { rowState, specialOver } from '#lib/service-day.js';
import { longDate } from '#lib/team.js';
import { placeOn } from '#lib/service-words.js';
import { askableFor } from './admin-data.js';
import { audit, getMeta, getService, todayIso } from './db.js';
import { cascadeOn, getHubSettings } from './hub-settings.js';
import { askToCover, expireRequests, slotWords } from './requests.js';

interface Row {
	id: string;
	service_id: string;
	slot: string;
	started_by: string;
	started_at: string;
	wait_hours: number;
	status: string;
	step: number;
	current: string;
}

interface StepAsk {
	id: string;
	asked: string;
	status: string;
}

const runningFor = (db: D1Database, serviceId: string, slot: string) =>
	db
		.prepare(
			`SELECT * FROM cover_cascades WHERE service_id = ? AND slot = ? AND status = 'running'`
		)
		.bind(serviceId, slot)
		.first<Row>();

/** End a cascade, only from the step we read (a stale caller changes nothing). */
async function finish(
	db: D1Database,
	c: Row,
	status: string,
	outcome: string,
	now: string
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE cover_cascades SET status = ?, outcome = ?, ended_at = ?
			 WHERE id = ? AND status = 'running' AND step = ?`
		)
		.bind(status, outcome, now, c.id, c.step)
		.run();
	return !!r.meta.changes;
}

/** Close the cascade's own ask if it is still waiting (never one that is mid-yes). */
const closeAsk = (db: D1Database, c: Row, status: string, outcome: string, now: string) =>
	db
		.prepare(
			`UPDATE slot_requests SET status = ?, answered_at = ?, outcome = ?
			 WHERE cascade_id = ? AND status = 'open'`
		)
		.bind(status, now, outcome, c.id)
		.run();

/** What one pass did: the person newly asked (for their phone), if anyone. */
export interface StepResult {
	asked?: string;
	/** The cascade ended in this pass, and how. */
	ended?: string;
}

/**
 * One pass over one running cascade: end it if its work is done, else ask the next person when
 * the last ask has closed. At most one ask per pass.
 */
async function step(db: D1Database, c: Row, now: Date): Promise<StepResult> {
	const iso = now.toISOString();
	const today = todayIso(now);
	if (!isSlotKey(c.slot)) {
		await finish(db, c, 'stopped', 'That job is not one the Schedule has', iso);
		return { ended: 'stopped' };
	}
	const slot = c.slot;
	const [s, meta, asks] = await Promise.all([
		getService(db, c.service_id),
		getMeta(db),
		db
			.prepare(
				`SELECT id, asked, status, cascade_step FROM slot_requests WHERE cascade_id = ?
				 ORDER BY cascade_step`
			)
			.bind(c.id)
			.all<StepAsk & { cascade_step: number }>()
	]);
	const last = asks.results.find((a) => a.cascade_step === c.step) ?? null;

	// A yes the Sheet took is the end, whatever the mirror says yet.
	if (last?.status === 'yes') {
		await finish(db, c, 'filled', `${last.asked} said yes`, iso);
		return { ended: 'filled' };
	}
	// "Over" is service-day.ts's call, never a time compared here.
	if (!s || s.date < today || rowState(now, s, meta?.setup) === 'over' || specialOver(now, s)) {
		if (await finish(db, c, 'over', 'The service is over', iso))
			await closeAsk(db, c, 'expired', 'The service is over', iso);
		return { ended: 'over' };
	}
	if (s.slots[slot] !== '') {
		if (await finish(db, c, 'taken', `Filled by ${s.slots[slot]}`, iso))
			await closeAsk(db, c, 'taken', `Filled by ${s.slots[slot]}`, iso);
		return { ended: 'taken' };
	}
	if (last) {
		if (last.status === 'open' || last.status === 'answering') return {};
		if (last.status === 'withdrawn') {
			await finish(db, c, 'stopped', 'The ask was taken back', iso);
			return { ended: 'stopped' };
		}
		if (last.status === 'taken') {
			await finish(db, c, 'taken', 'Filled another way', iso);
			return { ended: 'taken' };
		}
		if (last.status === 'failed') {
			// They said yes and the Sheet refused: a person has to finish this one.
			await finish(db, c, 'stuck', `${last.asked} said yes, but could not be put in`, iso);
			return { ended: 'stuck' };
		}
		// 'no' or 'expired': on to the next person below.
	}

	// Nobody new is asked at night; the first pull of the morning carries on.
	if (!mayAskNow(now)) return {};

	const candidates = await askableFor(db, today, c.service_id, slot);
	const wait = () =>
		askExpiry(now, waitHours(c.wait_hours, daysUntil(now, s.date.slice(0, 10)))).toISOString();
	const ask = (person: string, n: number) =>
		askToCover(
			db,
			c.started_by,
			{ serviceId: c.service_id, slot, asked: person, candidates },
			today,
			iso,
			{ cascadeId: c.id, step: n, expiresAt: wait() }
		);

	// A step that was claimed but whose ask never got written (the Worker died between the
	// two): write that same ask now, so the person is neither skipped nor asked twice.
	if (c.step > 0 && !last && c.current) {
		if (candidates.includes(c.current)) {
			const r = await ask(c.current, c.step);
			return r.ok ? { asked: c.current } : {};
		}
		// They stopped being free or trained before the ask went: nothing was sent, move on.
	}

	// Everyone this slot has already heard a no (or silence) from, in this cascade or by hand.
	const { results: before } = await db
		.prepare(
			`SELECT asked FROM slot_requests WHERE service_id = ? AND slot = ?
			 AND (status IN ('no', 'expired', 'failed')
			   -- Somebody a teammate suggested has had their one message (suggested-asks.ts).
			   OR (suggested_by IS NOT NULL AND outcome <> 'Not asked'))`
		)
		.bind(c.service_id, slot)
		.all<{ asked: string }>();
	const skip = new Set([...before.map((b) => b.asked), ...asks.results.map((a) => a.asked)]);
	if (c.current) skip.add(c.current);
	const next = candidates.find((n) => !skip.has(n));
	if (!next) {
		await finish(
			db,
			c,
			'exhausted',
			c.step ? 'Everyone who could cover was asked' : 'Nobody free and trained to ask',
			iso
		);
		return { ended: 'exhausted' };
	}

	// The claim: leave step N for N+1, naming N. Only one caller gets through.
	const claim = await db
		.prepare(
			`UPDATE cover_cascades SET step = step + 1, current = ?
			 WHERE id = ? AND status = 'running' AND step = ?`
		)
		.bind(next, c.id, c.step)
		.run();
	if (!claim.meta.changes) return {};
	const r = await ask(next, c.step + 1);
	// A refusal here (someone asked by hand a moment ago) leaves the claimed step unwritten;
	// the next pass writes it or moves on.
	return r.ok ? { asked: next } : {};
}

/** `step`, never throwing. */
async function safeStep(db: D1Database, c: Row, now: Date): Promise<StepResult> {
	try {
		return await step(db, c, now);
	} catch (e) {
		console.error(`cascade ${c.id} did not move`, (e as Error).name);
		return {};
	}
}

// ---------- the two places it moves from ----------

/**
 * The 5-minute pull: close asks that ran out, then move every running cascade one pass.
 * Returns the people newly asked (for `queuePush`). Never throws. With the setting off, any
 * cascade still running is ended (its open ask stays an ordinary ask and runs out by itself).
 */
export async function runCascades(db: D1Database, now = new Date()): Promise<string[]> {
	const asked: string[] = [];
	try {
		const { results } = await db
			.prepare(`SELECT * FROM cover_cascades WHERE status = 'running' ORDER BY started_at`)
			.all<Row>();
		if (!results.length) return asked;
		if (!(await cascadeOn(db))) {
			for (const c of results)
				await finish(db, c, 'stopped', 'Ask in turn was switched off', now.toISOString());
			return asked;
		}
		await expireRequests(db, now.toISOString());
		for (const c of results) {
			const r = await safeStep(db, c, now);
			if (r.asked) asked.push(r.asked);
		}
	} catch (e) {
		console.error('runCascades failed', (e as Error).name);
	}
	return asked;
}

/**
 * After an answer on /my: move the cascade on that ask's slot, if there is one, so a no asks
 * the next person at once. Returns who was newly asked. Never throws.
 */
export async function advanceAfterAnswer(
	db: D1Database,
	requestId: string,
	now = new Date()
): Promise<string[]> {
	try {
		const c = await db
			.prepare(
				`SELECT c.* FROM cover_cascades c JOIN slot_requests r ON r.cascade_id = c.id
				 WHERE r.id = ? AND c.status = 'running'`
			)
			.bind(requestId)
			.first<Row>();
		if (!c || !(await cascadeOn(db))) return [];
		const r = await safeStep(db, c, now);
		return r.asked ? [r.asked] : [];
	} catch (e) {
		console.error('advanceAfterAnswer failed', (e as Error).name);
		return [];
	}
}

// ---------- what a coordinator does ----------

export type CascadeOutcome = { ok: boolean; message: string; asked?: string };

/** "Ask in turn": start a cascade for one open slot and ask the first person. */
export async function startCascade(
	db: D1Database,
	by: string,
	input: { serviceId: string; slot: string },
	now = new Date()
): Promise<CascadeOutcome> {
	const settings = await getHubSettings(db);
	if (!settings.coverCascade)
		return { ok: false, message: 'Ask in turn is not switched on. Ask one person instead.' };
	const { serviceId, slot } = input;
	if (!isSlotKey(slot)) return { ok: false, message: 'That job is not one the Schedule has.' };
	const iso = now.toISOString();
	const today = todayIso(now);
	await expireRequests(db, iso);
	const [s, meta] = await Promise.all([getService(db, serviceId), getMeta(db)]);
	if (!s || s.date < today || rowState(now, s, meta?.setup) === 'over' || specialOver(now, s))
		return { ok: false, message: 'That service is no longer ahead.' };
	if (s.slots[slot] !== '')
		return { ok: false, message: `That job is already filled: ${s.slots[slot]}.` };
	const open = await db
		.prepare(
			`SELECT asked, asked_by FROM slot_requests
			 WHERE service_id = ? AND slot = ? AND status IN ('open', 'answering')`
		)
		.bind(serviceId, slot)
		.first<{ asked: string; asked_by: string }>();
	if (open)
		return {
			ok: false,
			message: `${open.asked_by} already asked ${open.asked}. Wait for their answer, or take that ask back first.`
		};
	if (!(await askableFor(db, today, serviceId, slot)).length)
		return { ok: false, message: 'Nobody is free and trained to ask for this one.' };

	const c: Row = {
		id: crypto.randomUUID(),
		service_id: serviceId,
		slot,
		started_by: by,
		started_at: iso,
		wait_hours: settings.coverCascadeHours,
		status: 'running',
		step: 0,
		current: ''
	};
	try {
		await db
			.prepare(
				`INSERT INTO cover_cascades (id, service_id, slot, started_by, started_at, wait_hours)
				 VALUES (?, ?, ?, ?, ?, ?)`
			)
			.bind(c.id, serviceId, slot, by, iso, c.wait_hours)
			.run();
	} catch (e) {
		// Two coordinators at once: the unique index lets only the first in.
		if (await runningFor(db, serviceId, slot))
			return { ok: false, message: 'Someone has already started asking in turn for this one.' };
		throw e;
	}
	await audit(db, by, 'startCascade', { id: c.id, serviceId, slot });
	const r = await safeStep(db, c, now);
	const what = `${slotWords(slot, placeOn(s))} on ${longDate(s.date)}`;
	if (r.asked)
		return {
			ok: true,
			asked: r.asked,
			message: `Asking in turn for ${what}, starting with ${r.asked}. Nobody is emailed.`
		};
	if (r.ended)
		return { ok: false, message: 'There was nobody left to ask for this one. Ask around.' };
	return {
		ok: true,
		message: `Asking in turn for ${what}. It is late, so the first ask goes in the morning.`
	};
}

/** A coordinator stops a cascade: it ends, and its open ask is taken back. */
export async function stopCascade(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<CascadeOutcome> {
	const iso = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE cover_cascades SET status = 'stopped', outcome = ?, ended_at = ?
			 WHERE id = ? AND status = 'running'`
		)
		.bind(`Stopped by ${by}`, iso, id)
		.run();
	if (!r.meta.changes) return { ok: false, message: 'That one has already finished.' };
	await db
		.prepare(
			`UPDATE slot_requests SET status = 'withdrawn', answered_at = ?, outcome = ?
			 WHERE cascade_id = ? AND status = 'open'`
		)
		.bind(iso, `Taken back by ${by}`, id)
		.run();
	await audit(db, by, 'stopCascade', { id });
	return { ok: true, message: 'Stopped. Nobody else will be asked. You can ask by hand now.' };
}
