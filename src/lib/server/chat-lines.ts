// Hub lines from the places that do the work (build C, docs/CHAT-NEXT-PLAN.md section 2c,
// docs/REFERENCE.md "Team chat", "Hub lines"). Each function here is called by the module that
// just did the thing (an import, a publish, a report, the pull), never by a page GET. They post
// one calm line through `postHubLine` (server/chat-hub.ts: once per thing per room, author `hub`,
// off unless chat and "Rooms that make themselves" are on and the kind is switched on), name
// nobody, and never throw. chat-hub.ts is loaded lazily so the work modules stay free of the chat
// code (no import cycle), and the socket nudge is sent when the Worker env is there.
import type { HubLine } from './chat-hub.js';
import { JOB_ROOMS, lineKey, hubRoomId, jobRoomId, type LineKind } from '#lib/chat-hub.js';
import { LEADERS_ROOM } from '#lib/chat.js';
import { chatHubOn } from '#lib/hub-settings.js';

async function workerEnv(): Promise<Env | undefined> {
	try {
		return (await import('cloudflare:workers')).env as Env;
	} catch {
		return undefined;
	}
}

/** Post one line; never throws. */
export async function hubLine(db: D1Database, line: HubLine, now = new Date()): Promise<number> {
	try {
		const { postHubLine } = await import('./chat-hub.js');
		return await postHubLine(db, line, { env: await workerEnv(), now });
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

/** An order of worship came in (or was re-read): #worship-order and that Sunday's crew rooms. */
export async function worshipOrderLine(
	db: D1Database,
	doc: { id: string; date: string; service: string | null; version?: string },
	now = new Date()
) {
	const { crewRoomsOn } = await import('./chat-hub.js').catch(() => ({ crewRoomsOn: null }));
	const crews = crewRoomsOn ? crewRoomsOn(doc.date) : [];
	const what = doc.service ? `the ${doc.service} service` : 'Sunday';
	return hubLine(
		db,
		line(
			'worship-order',
			[doc.id, doc.version ?? 'in'],
			[hubRoomId('worship-order'), ...crews],
			`The order of worship for ${what} on ${doc.date} is in.`,
			'/my/this-sunday/order'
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

/** A checklist for one job changed: that job's room. */
export async function checklistLine(
	db: D1Database,
	doc: { id: string; job: string; title: string; version: string },
	now = new Date()
) {
	const job = JOB_ROOMS.find((j) => j.key === doc.job);
	if (!job) return 0;
	const room = jobRoomId(job.key);
	return hubLine(
		db,
		line(
			'checklist',
			[doc.id, doc.version],
			room,
			`The ${doc.title} checklist changed.`,
			'/my/checklist'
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
			const [{ loadFaith }, { devotionsLine }] = await Promise.all([
				import('./faith.js'),
				import('./faith-hooks.js')
			]);
			const d = devotionsLine(await loadFaith(db, today, now, 'hub'));
			if (d) await post(line('devotions', [d.date], hubRoomId('devotions'), d.text, '/my/faith'));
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
					'The rota has not been read from the Sheet for over an hour.',
					'/admin'
				)
			);
		}
		await runChatHub(db, env, now);
	} catch (e) {
		console.error('pull lines failed', (e as Error)?.name);
	}
}
