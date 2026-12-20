// The church-staff overview (/admin/staff): a calm, read-only summary for the pastors.
// Rota names of the people serving are shown (first names, as on the printed rota); never
// an email, a phone number, an away date or who cannot make it. Counts only for enquiries.
import { NOT_NEEDED, type Service, type SlotKey } from '#lib/rota-types.js';
import { serviceSlots } from '#lib/slots.js';
import { SLOT_INFO, sheetTrainingJobs } from '#lib/admin-info.js';
import { onAnyRota } from '#lib/rota-teams.js';
import { serviceDayFor, specialOver } from '#lib/service-day.js';
import { addDays, getMeta, listPeople, listTraining, servicesInRange } from './db.js';
import { confirmationsFor, slotStates, swapEntries } from './confirmations.js';
import { ADMIN_WEEKS, trainStats, trainedPeople } from './admin-data.js';
import { listPages } from './wiki.js';
import { placeOn } from '#lib/service-words.js';

export type StaffSlotStatus = 'confirmed' | 'not-yet' | 'open';

export interface StaffSlot {
	/** The rota row and the job: two services on one date have the same jobs. */
	id: string;
	key: SlotKey;
	job: string;
	tone: string;
	service: string;
	/** Who is down for it; null when nobody is (an open job). */
	who: string | null;
	status: StaffSlotStatus;
}

export interface StaffWeek {
	date: string;
	special: boolean;
	needed: number;
	open: number;
	/** The jobs still open that day, e.g. "Camera (Traditional)". */
	openJobs: { job: string; service: string; tone: string }[];
}

/** Every job slot one service row needs, with who and how ready. "Can't make it" = open. */
export function staffSlots(row: Service, states: ReturnType<typeof slotStates>): StaffSlot[] {
	const out: StaffSlot[] = [];
	// The service seats: the church overview is about what each service needs. Photo and Video
	// are whole-Sunday extras and never a gap.
	for (const k of serviceSlots(row.slots, row.date)) {
		if (row.slots[k] === NOT_NEEDED) continue;
		const st = states[k];
		const info = SLOT_INFO[k];
		const base = {
			id: `${row.id}|${k}`,
			key: k,
			job: info.job,
			tone: info.tone,
			service: placeOn(row) ?? info.service
		};
		if (st && st.status !== 'cant') {
			out.push({ ...base, who: st.who, status: st.status });
		} else {
			// Open, or freed by someone who cannot make it: either way it needs someone.
			out.push({ ...base, who: null, status: 'open' });
		}
	}
	return out;
}

export function staffWeeks(services: Service[]): StaffWeek[] {
	const out: StaffWeek[] = [];
	for (const s of services) {
		let w = out.find((x) => x.date === s.date);
		if (!w) {
			w = { date: s.date, special: false, needed: 0, open: 0, openJobs: [] };
			out.push(w);
		}
		w.special ||= s.special;
		// The service seats: Photo and Video are never needed or open.
		for (const k of serviceSlots(s.slots, s.date)) {
			const v = s.slots[k];
			if (v === NOT_NEEDED) continue;
			w.needed++;
			if (v === '') {
				w.open++;
				const i = SLOT_INFO[k];
				w.openJobs.push({ job: i.job, service: placeOn(s) ?? i.service, tone: i.tone });
			}
		}
	}
	return out;
}

/** "Try a Sunday" sign-ups in the last `days` days. A count, never who. */
export async function recentEnquiryCount(db: D1Database, sinceIso: string): Promise<number> {
	const r = await db
		.prepare(`SELECT COUNT(*) AS n FROM enquiries WHERE created_at >= ?`)
		.bind(sinceIso)
		.first<{ n: number }>();
	return r?.n ?? 0;
}

export async function staffData(db: D1Database, today: string, now = new Date()) {
	const [services, people, training, pages, meta] = await Promise.all([
		servicesInRange(db, today, addDays(today, ADMIN_WEEKS * 7 - 1)),
		listPeople(db),
		listTraining(db),
		listPages(db),
		getMeta(db)
	]);
	// "This Sunday" moves on once today's services are over (service-day.ts).
	const from = serviceDayFor(today, now, services, meta?.setup);
	const date = services.find((s) => s.date.slice(0, 10) >= from)?.date ?? null;
	const day = services.filter((s) => s.date === date);
	const [confs, swaps] = await Promise.all([
		confirmationsFor(
			db,
			day.map((s) => s.id)
		),
		swapEntries(db)
	]);
	const slots = day.flatMap((row) => staffSlots(row, slotStates(row, confs, swaps)));
	const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
	const weeks = staffWeeks(services.filter((s) => !specialOver(now, s)));
	return {
		today,
		sunday: {
			date,
			special: day.some((s) => s.special),
			slots,
			confirmed: slots.filter((s) => s.status === 'confirmed').length,
			notYet: slots.filter((s) => s.status === 'not-yet').length,
			open: slots.filter((s) => s.status === 'open').length
		},
		weeks,
		openTotal: weeks.reduce((n, w) => n + w.open, 0),
		neededTotal: weeks.reduce((n, w) => n + w.needed, 0),
		// The whole Media Team (step 8 of docs/CREATIVE-SPLIT-PLAN.md): either rota, and Photo and
		// Video beside the AV jobs once the rota copy has them.
		onRotaCount: people.filter(onAnyRota).length,
		trainStats: trainStats(training, sheetTrainingJobs(meta?.trainingJobs)),
		trainedCount: trainedPeople(training, sheetTrainingJobs(meta?.trainingJobs)),
		enquiries30: await recentEnquiryCount(db, since),
		guides: pages
			.filter((p) => !p.parentId)
			.slice(0, 6)
			.map((p) => ({ title: p.title, summary: p.summary, href: `/wiki/${p.slug}` }))
	};
}

export type StaffData = Awaited<ReturnType<typeof staffData>>;
