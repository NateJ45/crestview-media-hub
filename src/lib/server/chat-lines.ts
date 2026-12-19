// Hub lines from the places that do the work (build C, docs/CHAT-NEXT-PLAN.md section 2c,
// docs/REFERENCE.md "Team chat", "Hub lines"). Each function here is called by the module that
// just did the thing (an import, a publish, a report, the pull), never by a page GET. They post
// one calm line through `postHubLine` (server/chat-hub.ts: once per thing per room, author `hub`,
// off unless chat and "Rooms that make themselves" are on and the kind is switched on), name
// nobody, and never throw. chat-hub.ts is loaded lazily so the work modules stay free of the chat
// code (no import cycle), and the socket nudge is sent when the Worker env is there.
import { addedServices, isFirstService, serviceName } from '#lib/catalog.js';
import { orderedServiceIds } from '#lib/service-sort.js';
import { servicesOn } from '#lib/slots.js';
import { servicesInRange } from './db.js';
import type { HubLine } from './chat-hub.js';
import { JOB_ROOMS, lineKey, hubRoomId, jobRoomId, type LineKind } from '#lib/chat-hub.js';
import { crewRoomId } from '#lib/chat-crew.js';
import { LEADERS_ROOM } from '#lib/chat.js';
import { chatHubOn } from '#lib/hub-settings.js';

/**
 * The Worker env, wrapped (a bare env is a proxy that throws on any read outside a request, even
 * `then`, which an async return or await would trip), or none when there is no request.
 */
async function workerEnv(): Promise<{ env: Env } | undefined> {
	try {
		const env = (await import('cloudflare:workers')).env as Env;
		void (env as { NOTIFY_SECRET?: string }).NOTIFY_SECRET;
		return { env };
	} catch {
		return undefined;
	}
}

/** Post one line; never throws. */
export async function hubLine(db: D1Database, line: HubLine, now = new Date()): Promise<number> {
	try {
		const { postHubLine } = await import('./chat-hub.js');
		return await postHubLine(db, line, { env: (await workerEnv())?.env, now });
	} catch {
		return 0;
	}
}

const line = (
	kind: LineKind,
	key: (string | number)[],
	room: string | string[],
	text: string,
	href?: string
): HubLine => ({ kind, key: lineKey(kind, ...key), room, text, href });

/**
 * "A message was pinned" (chat parity package 4): one quiet centred line, never pushed, naming
 * nobody. Once per message per room, so pinning it again later adds nothing.
 */
export async function pinLine(db: D1Database, room: string, messageId: number, now = new Date()) {
	return hubLine(
		db,
		line(
			'pin',
			[messageId],
			room,
			'A message was pinned.',
			`/my/chat/r/${encodeURIComponent(room)}#m${messageId}`
		),
		now
	);
}

/** "The room is now called #name": the name is already on screen in the header. */
export async function renameLine(db: D1Database, room: string, title: string, now = new Date()) {
	return hubLine(
		db,
		line('rename', [room, title, now.getTime()], room, `The room is now called #${title}.`),
		now
	);
}

/** An order of worship came in (or was re-read): #worship-order and that Sunday's crew rooms. */
export async function worshipOrderLine(
	db: D1Database,
	/** `named`: the special or added service it was given to. The crew rooms are the usual services'. */
	doc: {
		id: string;
		date: string;
		service: string | null;
		version?: string;
		named?: string;
	},
	now = new Date()
) {
	const { crewRoomsOn } = await import('./chat-hub.js').catch(() => ({ crewRoomsOn: null }));
	const crews = crewRoomsOn && !doc.named ? crewRoomsOn(doc.date) : [];
	const what = doc.named || (doc.service ? `the ${serviceName(doc.service)} service` : 'Sunday');
	return hubLine(
		db,
		line(
			'worship-order',
			[doc.id, doc.version ?? 'in'],
			[hubRoomId('worship-order'), ...crews],
			`The order of worship for ${what} on ${doc.date} is in.`,
			`/my/schedule/${doc.date.slice(0, 10)}?tab=order`
		),
		now
	);
}

/** A guide was published: #academy. */
export async function guideLine(
	db: D1Database,
	page: { id: string; slug: string; title: string; version: string },
	now = new Date()
) {
	return hubLine(
		db,
		line(
			'guide',
			[page.id, page.version],
			hubRoomId('academy'),
			`A guide was published: ${page.title}`,
			`/wiki/${page.slug}`
		),
		now
	);
}

/** The Training tab's job room for a checklist's role (Sound, ProPresenter, Stream, Camera). */
const CHECKLIST_JOB: Record<string, 'sound' | 'pro' | 'stream' | 'camera'> = {
	sound: 'sound',
	propresenter: 'pro',
	stream: 'stream',
	camera: 'camera'
};

/**
 * A checklist was published (`traditional-sound`): that job's room, once per version. Only the
 * service and the job in words, never who changed it or what it says.
 */
export async function checklistLine(
	db: D1Database,
	doc: { id: string; slug: string; version: string },
	now = new Date()
) {
	const [service, role] = doc.slug.split('-');
	const key = CHECKLIST_JOB[role ?? ''];
	const job = JOB_ROOMS.find((j) => j.key === key);
	if (!job || !service) return 0;
	const svc = service.charAt(0).toUpperCase() + service.slice(1);
	return hubLine(
		db,
		line(
			'checklist',
			[doc.id, doc.version],
			jobRoomId(job.key),
			`The ${svc} ${job.job} checklist changed.`,
			'/my/checklist'
		),
		now
	);
}

/**
 * Team news went up (`announcement`): the title only. Everyone's news goes to #announcements; a
 * job's news goes to that job's room; every other audience (service, Worship, Creative) stays in
 * the news itself, so the line never reaches someone the news was not for.
 */
export async function newsLine(
	db: D1Database,
	n: { id: string; title: string; audience: string; version: string },
	now = new Date()
) {
	const job = JOB_ROOMS.find((j) => j.job === n.audience);
	const room = n.audience === 'all' ? hubRoomId('announcements') : job ? jobRoomId(job.key) : '';
	if (!room) return 0;
	return hubLine(
		db,
		line('news', [n.id, n.version], room, `Team news: ${n.title}`, '/my/news'),
		now
	);
}

/** The Sunday recap was made: that Sunday's crew rooms and Leaders. Never what it says. */
export async function recapLine(db: D1Database, date: string, now = new Date()) {
	return hubLine(
		db,
		line(
			'recap',
			[date],
			[...(await dayCrewRooms(db, date)), LEADERS_ROOM],
			`The recap for Sunday ${date} is ready.`,
			'/my/recap'
		),
		now
	);
}

/** The crew rooms of a date's services, an added one only when that date's rota has it. */
async function dayCrewRooms(db: D1Database, date: string): Promise<string[]> {
	const { crewRoomsOn } = await import('./chat-hub.js').catch(() => ({ crewRoomsOn: null }));
	if (!crewRoomsOn) return [];
	const rooms = crewRoomsOn(date);
	if (!addedServices().length) return rooms;
	const row = (await servicesInRange(db, date, date).catch(() => [])).find((r) => !r.special);
	const added = row ? servicesOn(row.slots).filter((s) => !isFirstService(s)) : [];
	return [...rooms, ...added.flatMap((s) => crewRoomsOn(date, s))];
}

/** How the day's stream ran (counts only, from the booth bridge): that Sunday's crew rooms. */
export async function streamDayLine(db: D1Database, date: string, text: string, now = new Date()) {
	return hubLine(
		db,
		line('stream', [date], await dayCrewRooms(db, date), text, `/my/schedule/${date}`),
		now
	);
}

/** A live run started or ended: that service's crew room. No caller, no names. */
export async function liveLine(
	db: D1Database,
	r: { id: string; date: string; service: string; what: 'start' | 'end' },
	now = new Date()
) {
	if (r.service !== 'Traditional' && r.service !== 'Contemporary') return 0;
	return hubLine(
		db,
		line(
			'live',
			[r.id, r.what],
			crewRoomId(r.date, r.service),
			r.what === 'start'
				? `The ${serviceName(r.service)} service is being called now.`
				: `The ${serviceName(r.service)} service run has ended.`,
			'/live'
		),
		now
	);
}

/** A social card is Ready or Posted (never the youth account): #social-desk. No title, no maker. */
export async function socialLine(
	db: D1Database,
	p: { id: string; state: string; account: string },
	now = new Date()
) {
	if (p.account === 'youth' || (p.state !== 'ready' && p.state !== 'posted')) return 0;
	return hubLine(
		db,
		line(
			'social',
			[p.id, p.state],
			hubRoomId('social-desk'),
			p.state === 'ready' ? 'A card is ready to post.' : 'A card was posted.',
			`/my/social/${p.id}`
		),
		now
	);
}

/**
 * A "Something's wrong?" report was sent: #help-desk. The service only. Never who sent it, never
 * their words, nothing about whether it was anonymous.
 */
export async function problemLine(db: D1Database, service: string, now = new Date()) {
	const svc = orderedServiceIds().includes(service)
		? `the ${serviceName(service)} service`
		: 'a service';
	return hubLine(
		db,
		line(
			'problem',
			[crypto.randomUUID().slice(0, 12)],
			hubRoomId('help-desk'),
			`A problem was reported for ${svc}. The leaders have it.`,
			'/my/help'
		),
		now
	);
}

/** A shoot was posted: #shoot-board. No names. */
export async function shootLine(
	db: D1Database,
	s: { id: string; title: string; date: string },
	now = new Date()
) {
	return hubLine(
		db,
		line(
			'shoot',
			[s.id, 'new'],
			hubRoomId('shoot-board'),
			`New shoot on the board: ${s.title}, ${s.date}.`,
			'/my/shoots'
		),
		now
	);
}

/** An event was published (never a draft): #announcements. */
export async function eventLine(
	db: D1Database,
	e: { id: string; title: string; date: string },
	now = new Date()
) {
	return hubLine(
		db,
		line(
			'event',
			[e.id, 'published'],
			hubRoomId('announcements'),
			`New event: ${e.title}, ${e.date}.`,
			'/my/events'
		),
		now
	);
}

/** A fault was reported: #gear-and-faults. Never who reported it, never their words. */
export async function faultLine(
	db: D1Database,
	f: { id: string; gearName: string | null; stopping: boolean },
	now = new Date()
) {
	const on = f.gearName ? ` on ${f.gearName}` : '';
	return hubLine(
		db,
		line(
			'fault',
			[f.id, 'new'],
			hubRoomId('gear-and-faults'),
			`A fault was reported${on}${f.stopping ? '. It stops the service' : ''}.`,
			'/my/gear'
		),
		now
	);
}

/** A new wish: #wishlist. The wish's own name, never who asked. */
export async function wishLine(db: D1Database, w: { id: string; name: string }, now = new Date()) {
	return hubLine(
		db,
		line('wish', [w.id], hubRoomId('wishlist'), `New on the wishlist: ${w.name}`, '/my/gear'),
		now
	);
}

/** Someone asked to try a job: Leaders. The job only, never the person. */
export async function enquiryLine(
	db: D1Database,
	e: { id: string | number; job: string },
	now = new Date()
) {
	return hubLine(
		db,
		line(
			'enquiry',
			[e.id],
			LEADERS_ROOM,
			`Someone asked to try ${e.job || 'a job'}. It is on the enquiries board.`,
			'/admin/enquiries'
		),
		now
	);
}

/**
 * The pull's lines: the day's #devotions (once per church date), upkeep that has come due (once
 * per job and due date, #gear-and-faults), and a quiet Leaders line when the Sheet has not been
 * read for an hour (once per stall). Then the chat hub's own runs (scheduled send, workflows,
 * outside events, meet someone). Never throws.
 */
export async function runPullLines(db: D1Database, env: Env, now = new Date()): Promise<void> {
	try {
		const { getHubSettings } = await import('./hub-settings.js');
		if (!chatHubOn(await getHubSettings(db))) return;
		const { runChatHub, postHubLine } = await import('./chat-hub.js');
		const post = (l: HubLine) => postHubLine(db, l, { env, now, settingsOn: true });
		const { todayIso, lastChecked } = await import('./db.js');
		const today = todayIso(now);
		// #devotions: the day's reading, composed by faith-hooks.ts.
		try {
			const [{ loadFaith, officeOnFile }, { devotionsLine }] = await Promise.all([
				import('./faith.js'),
				import('./faith-hooks.js')
			]);
			const [f, office] = await Promise.all([loadFaith(db, today, now, 'hub'), officeOnFile(db)]);
			const d = devotionsLine(f, office);
			if (d) await post(line('devotions', [d.date], hubRoomId('devotions'), d.text, d.href));
		} catch {
			/* the faith pages are optional */
		}
		// Upkeep that is due today or earlier.
		try {
			const { dueUpkeep } = await import('./gear-upkeep.js');
			for (const j of (await dueUpkeep(db, today)).slice(0, 5))
				await post(
					line(
						'upkeep',
						[j.id, j.nextDue],
						hubRoomId('gear-and-faults'),
						`Upkeep due: ${j.what}${j.gearName ? ` (${j.gearName})` : ''}.`,
						'/my/gear'
					)
				);
		} catch {
			/* upkeep is optional */
		}
		// The Sheet has not been read for an hour.
		const last = await lastChecked(db);
		if (last && now.getTime() - Date.parse(last) > 3600_000) {
			await post(
				line(
					'sync',
					[last],
					LEADERS_ROOM,
					"The hub's five-minute jobs have not run for over an hour.",
					'/admin'
				)
			);
		}
		await runChatHub(db, env, now);
	} catch (e) {
		console.error('pull lines failed', (e as Error)?.name);
	}
}
