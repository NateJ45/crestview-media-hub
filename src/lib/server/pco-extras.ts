// Planning Center extras as hub events (README "Hub integrations"): plan times, declines, room
// bookings and check-in counts. Runs from the pull only, through `runHubEvents`; it never throws,
// makes no request unless both PCO secrets are set, and rests at least 10 minutes between runs.
// Kept: position names, times, room names, counts. Never People, notes or giving, and a decline
// never names the person and never fills a slot.
import { envText, eventKey, type HubEvent } from '#lib/hub-events.js';
import {
	checkinLine,
	dataRows,
	declineLine,
	dayOf,
	matchHubEvent,
	planTimesLine,
	readCheckinTimes,
	readDeclinedPositions,
	readPlanTimes,
	readResourceNames,
	readRoomBookings,
	roomLine,
	sundayBefore,
	sundayFrom
} from '#lib/pco-extras.js';
import { readPlans, readServiceTypes, serviceOfType } from '#lib/planning-center.js';
import { recently, setState, type Producer, type ProducerCtx } from './hub-events.js';
import { readCapped } from './read-capped.js';
import { SCHEDULE_DESK } from '#lib/schedule-link.js';

const SERVICES = 'https://api.planningcenteronline.com/services/v2';
const CALENDAR = 'https://api.planningcenteronline.com/calendar/v2';
const CHECKINS = 'https://api.planningcenteronline.com/check-ins/v2';

export const PCO_EXTRAS_LIMITS = {
	restMs: 10 * 60 * 1000,
	answerBytes: 1_000_000,
	timeoutMs: 10_000,
	plansPerType: 2,
	checkinEvents: 5
} as const;

async function getJson(ctx: ProducerCtx, url: string): Promise<unknown> {
	const auth = btoa(`${envText(ctx.env, 'PCO_APP_ID')}:${envText(ctx.env, 'PCO_SECRET')}`);
	try {
		const res = await ctx.fetch(url, {
			headers: { authorization: `Basic ${auth}`, accept: 'application/json' },
			signal: AbortSignal.timeout(PCO_EXTRAS_LIMITS.timeoutMs)
		});
		if (!res.ok) return null;
		const bytes = await readCapped(res.body, PCO_EXTRAS_LIMITS.answerBytes);
		if (!bytes) return null;
		return JSON.parse(new TextDecoder().decode(bytes));
	} catch {
		return null;
	}
}

const q = (s: string) => encodeURIComponent(s);

async function picks(db: D1Database) {
	const r = await db
		.prepare('SELECT traditional_type, contemporary_type FROM pco_settings WHERE id = 1')
		.first<{ traditional_type: string | null; contemporary_type: string | null }>()
		.catch(() => null);
	return { traditional: r?.traditional_type ?? null, contemporary: r?.contemporary_type ?? null };
}

/** Plan times (a) and declines (b) for the next Sunday's and the next plans of our two services. */
async function plansPart(ctx: ProducerCtx): Promise<HubEvent[]> {
	const out: HubEvent[] = [];
	const at = ctx.now.toISOString();
	const today = dayOf(ctx.now);
	const sunday = sundayFrom(today);
	const types = readServiceTypes(await getJson(ctx, `${SERVICES}/service_types`));
	const pick = await picks(ctx.db);
	for (const type of types) {
		const service = serviceOfType(type, pick);
		if (!service) continue;
		const plans = readPlans(
			await getJson(
				ctx,
				`${SERVICES}/service_types/${q(type.id)}/plans?filter=future&order=sort_date&per_page=${PCO_EXTRAS_LIMITS.plansPerType}`
			)
		);
		for (const plan of plans.slice(0, PCO_EXTRAS_LIMITS.plansPerType)) {
			const day = dayOf(plan.sortDate);
			const base = `${SERVICES}/service_types/${q(type.id)}/plans/${q(plan.id)}`;
			if (day === sunday) {
				const line = planTimesLine(
					service,
					readPlanTimes(await getJson(ctx, `${base}/plan_times`))
				);
				if (line)
					out.push({
						key: eventKey(
							'pco-plan-times',
							day,
							service,
							line.replace(/^Planning Center has /, '')
						),
						kind: 'pco-plan-times',
						room: 'crew',
						text: line,
						at
					});
			}
			const declined = readDeclinedPositions(
				await getJson(ctx, `${base}/team_members?per_page=100`)
			);
			const seen = new Map<string, number>();
			for (const position of declined) {
				const n = (seen.get(position) ?? 0) + 1;
				seen.set(position, n);
				out.push({
					key: eventKey('pco-decline', plan.id, position, n),
					kind: 'pco-decline',
					room: 'leaders',
					text: declineLine(position, day),
					href: SCHEDULE_DESK,
					at
				});
			}
		}
	}
	return out;
}

/** Calendar room bookings (c), matched to hub events by day and title. */
async function roomsPart(ctx: ProducerCtx): Promise<HubEvent[]> {
	const today = dayOf(ctx.now);
	const until = dayOf(new Date(ctx.now.getTime() + 45 * 86400000));
	const { results: events } = await ctx.db
		.prepare(
			`SELECT id, title, date FROM events
			 WHERE status = 'open' AND draft = 0 AND date >= ?1 AND date <= ?2`
		)
		.bind(today, until)
		.all<{ id: string; title: string; date: string }>();
	if (!events.length) return [];
	const body = await getJson(
		ctx,
		`${CALENDAR}/event_instances?filter=future&order=starts_at&per_page=50&include=event,resource_bookings`
	);
	let names = new Map<string, string>();
	let bookings = readRoomBookings(body);
	if (bookings.some((b) => b.unresolved.length)) {
		names = readResourceNames(await getJson(ctx, `${CALENDAR}/resources?per_page=100`));
		bookings = readRoomBookings(body, names);
	}
	const out: HubEvent[] = [];
	for (const b of bookings) {
		if (!b.rooms.length) continue;
		const hub = matchHubEvent(b, events);
		if (!hub) continue;
		out.push({
			key: eventKey('pco-room-booking', hub.id, b.rooms.join('+')),
			kind: 'pco-room-booking',
			room: 'event',
			subject: hub.id,
			text: roomLine(b.title, b.rooms, b.day),
			href: '/my/events',
			at: ctx.now.toISOString()
		});
	}
	return out;
}

/** Check-in counts (d) for the most recent finished Sunday, as one counts-only line. */
async function checkinsPart(ctx: ProducerCtx): Promise<HubEvent[]> {
	const yesterday = dayOf(new Date(ctx.now.getTime() - 86400000));
	const sunday = sundayBefore(yesterday);
	const events = dataRows(await getJson(ctx, `${CHECKINS}/events?per_page=10`));
	const sum = { guests: 0, regulars: 0, volunteers: 0 };
	let found = false;
	for (const ev of events.slice(0, PCO_EXTRAS_LIMITS.checkinEvents)) {
		const times = readCheckinTimes(
			await getJson(ctx, `${CHECKINS}/events/${q(ev.id)}/event_times?order=-starts_at&per_page=10`)
		);
		for (const t of times) {
			if (t.day !== sunday || Date.parse(t.startsAt) > ctx.now.getTime()) continue;
			found = true;
			sum.guests += t.guests;
			sum.regulars += t.regulars;
			sum.volunteers += t.volunteers;
		}
	}
	if (!found || sum.guests + sum.regulars + sum.volunteers === 0) return [];
	return [
		{
			key: eventKey('pco-checkins', sunday),
			kind: 'pco-checkins',
			room: 'recap',
			text: checkinLine(sunday, sum),
			at: ctx.now.toISOString()
		}
	];
}

export const producePcoExtras: Producer = async (ctx) => {
	try {
		if (!envText(ctx.env, 'PCO_APP_ID') || !envText(ctx.env, 'PCO_SECRET')) return [];
		if (await recently(ctx.db, 'pco-extras', PCO_EXTRAS_LIMITS.restMs, ctx.now)) return [];
		await setState(ctx.db, 'pco-extras', 'ran', ctx.now);
		const out: HubEvent[] = [];
		for (const part of [plansPart, roomsPart, checkinsPart]) {
			try {
				out.push(...(await part(ctx)));
			} catch {
				// one part failing never stops the others
			}
		}
		return out;
	} catch {
		return [];
	}
};
