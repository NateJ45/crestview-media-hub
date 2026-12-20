// Someone steps back from the rota (flow audit package 9, round 2 finding 2). Taking them off the
// Roster used to leave their future Sundays filled with their name, so Schedule said "All filled"
// and the first sign of the gap was an empty seat on the day. The Roster sheet now lists those
// jobs and offers to open them for cover: each is one ordinary `setSlot` through `callAction`,
// guarded on the name it held, so an open job reaches Needs you like any other. Only jobs are
// emptied: nothing is deleted, past Sundays are never touched, and what they did stays. The
// person taken off is not emailed about it (sunday-mail.ts).
import { SLOT_INFO } from '#lib/admin-info.js';
import type { SlotKey } from '#lib/rota-types.js';
import { allSlots } from '#lib/slots.js';
import { addDays, audit, servicesInRange, todayIso } from './db.js';
import { serviceOn } from '#lib/service-words.js';
import { callAction, type SheetEnv } from './sheet.js';
import { sheetByFor } from './sheet-by.js';

/** How far ahead a rota is ever filled in; well past the year Setup lays out. */
const AHEAD_DAYS = 800;

export interface FutureJob {
	/** The service row. */
	id: string;
	date: string;
	slot: SlotKey;
	/** "Sound, Traditional", or "Sound, Christmas Eve" on a special service, as the sheet lists it. */
	job: string;
	/** The name exactly as the cell holds it: what the write expects. */
	held: string;
}

const key = (name: string) => name.trim().toLowerCase();

/** Every job each person holds from `today` on, by lower-cased rota name, in date order. */
export async function futureJobs(
	db: D1Database,
	today = todayIso()
): Promise<Record<string, FutureJob[]>> {
	const out: Record<string, FutureJob[]> = {};
	for (const s of await servicesInRange(db, today, addDays(today, AHEAD_DAYS))) {
		for (const slot of allSlots(s.slots, s.date)) {
			const held = s.slots[slot];
			if (!held?.trim()) continue;
			const info = SLOT_INFO[slot];
			(out[key(held)] ??= []).push({
				id: s.id,
				date: s.date,
				slot,
				job: `${info.job}, ${serviceOn(info.service, s)}`,
				held
			});
		}
	}
	for (const list of Object.values(out)) list.sort((a, b) => a.date.localeCompare(b.date));
	return out;
}

/**
 * Empties each job `name` holds from today on (only those after `after`, their last Sunday, when
 * one is given, and only those `mayOpen` allows: Photo and Video are a Creative leader's). One
 * write at a time; a refused one is counted and the rest still go.
 */
export async function openFutureJobs(
	d: { env: SheetEnv; db: D1Database; refresh?: () => Promise<unknown> },
	by: string,
	name: string,
	{
		after = '',
		mayOpen = () => true,
		today = todayIso()
	}: { after?: string; mayOpen?: (slot: SlotKey) => boolean; today?: string } = {}
): Promise<{ opened: number; failed: number }> {
	const jobs = ((await futureJobs(d.db, today))[key(name)] ?? []).filter(
		(j) => j.date > after && mayOpen(j.slot)
	);
	if (!jobs.length) return { opened: 0, failed: 0 };
	const sheetBy = (await sheetByFor(d.db, by)) ?? by;
	let opened = 0;
	for (const j of jobs) {
		const r = await callAction(d.env, {
			action: 'setSlot',
			by: sheetBy,
			id: j.id,
			slot: j.slot,
			value: '',
			expected: j.held
		});
		if (r.ok) opened++;
	}
	// The pages read the mirror, so bring it up to date before the sheet answers.
	try {
		await d.refresh?.();
	} catch (e) {
		console.error('[leaving] refresh after write failed', (e as Error).message);
	}
	await audit(d.db, by, 'openForCover', { name, opened, failed: jobs.length - opened });
	return { opened, failed: jobs.length - opened };
}
