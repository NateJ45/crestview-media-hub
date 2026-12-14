// Early warning about the coming service day's order of worship (2026-12-02): the pure rules.
// Coordinators hear in the hub, before Sunday, when the planner's order has not come in or did
// not read well. In the hub only: a "Needs you" row on /admin (admin-queue.ts) and a notice
// (for-you.ts); nothing is emailed or pushed, and nobody but coordinators sees it.
//
// What it says, per service that has a time that day:
//   missing   no order of worship is filed for it by Thursday evening church time
//             (ORDER_WATCH.dueDays before the day, at dueMinutes)
//   unread    a file came in as the order but no run of service could be read from it
//   thin      the run of service read as fewer than four items
//   ai        the AI reader picked the items out: they need a look
//   unplaced  many lines were left out of the run
// The last four rest once a coordinator presses "Looks right" on the file (/admin/worship);
// reading, moving or replacing the file wakes them again. Wording is neutral: "not yet" is not
// a fault, and none of this is ever red.
import { serviceName } from './catalog.js';
import { churchClock } from './service-status.js';
import type { ServiceName } from './team.js';

export const ORDER_WATCH = {
	/** Fewer items than this is not a run of service (the readers' own floor). */
	minItems: 4,
	/** This many lines left out of the run is worth a look. */
	unplaced: 6,
	/** The order is expected this many days before the service day (Thursday for a Sunday)... */
	dueDays: 3,
	/** ...by this minute of the church's day (18:00). */
	dueMinutes: 18 * 60
};

export type OrderAlertType = 'missing' | 'unread' | 'thin' | 'ai' | 'unplaced';

export interface OrderAlert {
	type: OrderAlertType;
	/** The service day it is about, yyyy-MM-dd. */
	day: string;
	service: ServiceName;
	/** The file it is about; none for `missing`. */
	docId?: string;
	/** When the file came in ('' for `missing`). */
	at: string;
	title: string;
	detail: string;
}

/** One active order-of-worship file for the day, as the rules need it. */
export interface WatchDoc {
	id: string;
	service: ServiceName;
	receivedAt: string;
	/** Items in the run of service read from it; null when none could be read. */
	items: number | null;
	unplaced: number;
	byAi: boolean;
	/** A coordinator pressed "Looks right" since it was last read. */
	checked: boolean;
}

export interface WatchInput {
	now: Date;
	/** The coming service day, or null when there is none to watch. */
	day: string | null;
	/** The services that have a time that day (a special row has none). */
	services: ServiceName[];
	/** The active files filed as that day's order of worship. */
	docs: WatchDoc[];
	/** When the email import last brought any file in, or null when it never has. */
	lastImport?: string | null;
}

function addDays(iso: string, n: number): string {
	const d = new Date(`${iso}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

const dayWords = (iso: string) =>
	new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
		weekday: 'long',
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});

/** Is the order for `day` expected by now? From Thursday 6pm church time for a Sunday. */
export function orderDue(now: Date, day: string): boolean {
	const clock = churchClock(now);
	const due = addDays(day, -ORDER_WATCH.dueDays);
	return clock.date > due || (clock.date === due && clock.minutes >= ORDER_WATCH.dueMinutes);
}

/** The newest file wins, as on the order page (worship-docs.ts weekDocs). */
const newest = (list: WatchDoc[]) =>
	[...list].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0];

/** What a coordinator should know about the coming day's order. Never throws. */
export function orderAlerts(input: WatchInput): OrderAlert[] {
	try {
		const { now, day } = input;
		if (!day) return [];
		// Once the day has gone there is nothing left to do about its order.
		if (day < churchClock(now).date) return [];
		const out: OrderAlert[] = [];
		const about = [
			...new Set<ServiceName>([...input.services, ...input.docs.map((d) => d.service)])
		].sort((a, b) => Number(a !== 'Traditional') - Number(b !== 'Traditional'));
		for (const service of about) {
			const mine = input.docs.filter((d) => d.service === service);
			const read = newest(mine.filter((d) => d.items !== null));
			const doc = read ?? newest(mine);
			const base = { day, service, docId: doc?.id, at: doc?.receivedAt ?? '' };
			if (!doc) {
				if (!input.services.includes(service) || !orderDue(now, day)) continue;
				const last = input.lastImport
					? `The email import last brought a file in on ${dayWords(input.lastImport)}.`
					: 'The email import has not brought a file in yet.';
				out.push({
					...base,
					type: 'missing',
					title: `No ${serviceName(service)} order of worship yet for ${dayWords(day)}`,
					detail: `${last} Add the file here if you have it; the team sees the usual order until then.`
				});
				continue;
			}
			if (doc.checked) continue;
			if (!read) {
				out.push({
					...base,
					type: 'unread',
					title: `The ${serviceName(service)} order came in but its items could not be read`,
					detail:
						'The team sees the whole document and the usual order. Read it again, or mark it as looked at.'
				});
			} else if ((read.items ?? 0) < ORDER_WATCH.minItems) {
				const n = read.items ?? 0;
				out.push({
					...base,
					type: 'thin',
					title: `The ${serviceName(service)} order read as only ${n} ${n === 1 ? 'item' : 'items'}`,
					detail: 'Check it against the document. It may be another sheet filed as the order.'
				});
			} else if (read.byAi) {
				out.push({
					...base,
					type: 'ai',
					title: `The ${serviceName(service)} order was read by AI`,
					detail: `${read.items} items. Check them against the document, then mark it as looked at.`
				});
			} else if (read.unplaced >= ORDER_WATCH.unplaced) {
				out.push({
					...base,
					type: 'unplaced',
					title: `${read.unplaced} lines of the ${serviceName(service)} order were left out of the run`,
					detail: 'They are in the Document view. Check nothing that matters is missing.'
				});
			}
		}
		return out;
	} catch {
		return [];
	}
}

/** A stable key for one alert (the notice's key). */
export const alertKey = (a: OrderAlert) =>
	`worship-order:${a.type}:${a.day}:${a.service}${a.docId ? `:${a.docId}` : ''}`;

/** Does this file have an alert a coordinator can rest with "Looks right"? */
export const restable = (a: OrderAlert) => a.type !== 'missing';
