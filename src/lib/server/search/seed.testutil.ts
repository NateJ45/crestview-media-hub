// Placeholder content for the search tests: the fixture rota (placeholder names) plus made-up
// guides, a course, gear, faults, news, a meeting and a shoot. Nothing here is real.
import fixture from '../../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from '../d1-sqlite.testutil';
import { upsertSnapshot } from '../db';
import { seedChecklists } from '../checklists.testutil';
import { createDocument, publish } from '../documents';

export const TODAY = '2026-11-21';
const AT = '2026-11-01T12:00:00.000Z';

export interface SeedPage {
	slug: string;
	title: string;
	area?: string;
	summary?: string;
	jobs?: string[];
	symptoms?: string[];
	body: string;
}

export const PAGES: SeedPage[] = [
	{
		slug: 'sound/desk-basics',
		title: 'Mixing desk basics',
		area: 'sound',
		jobs: ['sound'],
		summary: 'Turning the desk on and setting levels in the Main Sanctuary.',
		body: 'Start here.\n\n## Power on\n\nSwitch on the desk before the amplifier rack. Wait for the lights to settle.\n\n## Set the choir microphones\n\nBring the choir faders up to the marked line.'
	},
	{
		slug: 'sound/wireless-mics',
		title: 'Wireless microphones',
		area: 'sound',
		jobs: ['sound'],
		summary: 'Handheld and lapel packs.',
		body: 'Care for the packs.\n\n## Batteries\n\nPut fresh batteries in every lapel pack before each service.\n\n## Pairing\n\nHold the sync button until the receiver blinks.'
	},
	{
		slug: 'troubleshooting/feedback',
		title: 'Howling and feedback',
		area: 'troubleshooting',
		jobs: ['sound'],
		symptoms: ['squealing speakers', 'ringing noise'],
		summary: 'When the speakers ring or squeal.',
		body: 'Act calmly.\n\n## Pull the fader down\n\nPull down the fader of the microphone that is ringing, then bring it back slowly.'
	},
	{
		slug: 'slides/playlist',
		title: 'Building the slides playlist',
		area: 'pp',
		jobs: ['pp'],
		summary: 'How the ProPresenter playlist is put together each week.',
		body: 'Open the library.\n\n## Add hymns\n\nDrag each hymn into the playlist and check the verse numbers against the bulletin.\n\n## Lower thirds\n\nName captions use the lower third template.'
	},
	{
		slug: 'stream/going-live',
		title: 'Going live',
		area: 'stream',
		jobs: ['stream'],
		summary: 'Starting the online broadcast for the Main Sanctuary.',
		body: 'Check the title first.\n\n## Start the encoder\n\nStart the encoder ten minutes early and watch the preview.\n\n## End the broadcast\n\nStop the broadcast after the postlude, then check the recording.'
	},
	{
		slug: 'camera/presets',
		title: 'Camera presets',
		area: 'camera',
		jobs: ['camera'],
		summary: 'The saved positions for the PTZ camera.',
		body: 'Six positions are saved.\n\n## Pulpit shot\n\nPreset two frames the pulpit. Use it for the sermon.\n\n## Wide shot\n\nPreset one shows the whole chancel.'
	},
	{
		slug: 'rooms/projector',
		title: 'Projector and screens',
		area: 'rooms',
		jobs: ['pp'],
		summary: 'The Middle Sanctuary projector.',
		body: 'The remote lives in the booth drawer.\n\n## Warm up\n\nTurn the projector on twenty minutes before the service.'
	},
	{
		slug: 'learn/booth-basics/safety',
		title: 'Booth safety',
		area: 'course',
		summary: 'Cables, drinks and exits.',
		body: 'Keep drinks off the booth.\n\n## Cables\n\nTape down any cable that crosses a walkway.'
	}
];

export async function addPage(db: D1Database, p: SeedPage) {
	await db
		.prepare(
			`INSERT INTO wiki_pages (id, slug, title, summary, area, jobs, symptoms, body, position, created_at, updated_at, updated_by)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9, ?9, 'Import')`
		)
		.bind(
			`p-${p.slug}`,
			p.slug,
			p.title,
			p.summary ?? '',
			p.area ?? '',
			JSON.stringify(p.jobs ?? []),
			JSON.stringify(p.symptoms ?? []),
			p.body,
			AT
		)
		.run();
}

export async function addDoc(
	db: D1Database,
	kind: string,
	slug: string,
	title: string,
	body: string,
	meta: Record<string, unknown>,
	at = new Date(AT)
) {
	const made = await createDocument(db, { kind, slug, title, body, meta }, 'Sam', at);
	if (!made.ok) throw new Error(`seed ${kind} ${slug}: ${made.problem}`);
	const live = await publish(db, made.doc.id, 'Sam', '', at);
	if (!live.ok) throw new Error(`publish ${slug}: ${live.problem}`);
	return live.doc;
}

export async function addGear(
	db: D1Database,
	id: string,
	name: string,
	purpose: string,
	opts: { job?: string; room?: string; kind?: string; notes?: string } = {}
) {
	await db
		.prepare(
			`INSERT INTO gear (id, name, kind, job, room, purpose, notes, created_by, created_at, updated_by, updated_at)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'Sam', ?8, 'Sam', ?8)`
		)
		.bind(
			id,
			name,
			opts.kind ?? 'audio',
			opts.job ?? '',
			opts.room ?? '',
			purpose,
			opts.notes ?? '',
			AT
		)
		.run();
}

export async function seedSearch() {
	const db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	await seedChecklists(db);
	for (const p of PAGES) await addPage(db, p);
	await addDoc(db, 'course', 'booth-basics', 'Booth basics', '', {
		summary: 'The first things to know in the booth.',
		level: 'Beginner',
		order: 1,
		lessons: [{ id: 'safety', guide: 'learn/booth-basics/safety', minutes: 5, links: [] }],
		quiz: { passMark: 80, questions: [] }
	});
	await addDoc(
		db,
		'announcement',
		'carol-rehearsal',
		'Carol service rehearsal',
		'Extra microphones for the carol service. Call 555-0142 or write to booth@example.org.',
		{
			audience: 'all'
		}
	);
	await addDoc(
		db,
		'announcement',
		'stream-title',
		'Stream titles changed',
		'Use the new stream title format.',
		{
			audience: 'Stream'
		}
	);
	await addDoc(db, 'meeting', 'december-team', 'December team meeting', 'Planning Christmas.', {
		date: '2026-12-02',
		start: '19:00',
		end: '20:00',
		place: 'Library',
		audience: 'all'
	});
	await addGear(db, 'amp001', 'Amplifier rack', 'Powers the Main Sanctuary loudspeakers.', {
		job: 'sound',
		room: 'Main Sanctuary',
		notes: 'PRIVATE-NOTE spare fuse in the drawer'
	});
	await addGear(db, 'cam001', 'Balcony camera', 'The PTZ camera on the balcony rail.', {
		job: 'camera',
		room: 'Main Sanctuary',
		kind: 'video'
	});
	await db
		.prepare(
			`INSERT INTO gear_maps (id, name, room, width, height, created_by, created_at, updated_by, updated_at)
			 VALUES ('m1', 'Sanctuary signal path', 'Main Sanctuary', 1200, 600, 'Sam', ?1, 'Sam', ?1)`
		)
		.bind(AT)
		.run();
	await db
		.prepare(
			`INSERT INTO faults (id, gear_id, what, happened_at, stopping, person, created_at, updated_at, updated_by)
			 VALUES ('f1', 'cam001', 'SECRET-FAULT the balcony picture flickers', '2026-11-15T10:40', 0, 'Casey', ?1, ?1, 'Casey')`
		)
		.bind(AT)
		.run();
	await db
		.prepare(
			`INSERT INTO shoots (id, date, start, title, place, kind, needs, brief, created_by, created_at, updated_at)
			 VALUES ('s1', '2026-12-05', '10:00', 'Christmas market photos', 'Fellowship hall', 'photo', 2, 'Stalls\nChoir', 'Sam', ?1, ?1)`
		)
		.bind(AT)
		.run();
	// Two events (migration 0128): a Creative one with someone on it, and a Worship one.
	await db
		.prepare(
			`INSERT INTO events (id, team, title, date, start, place, notes, created_by, created_at, updated_at) VALUES
			 ('e1', 'creative', 'Craft fair', '2026-12-12', '09:00', 'Fellowship hall', 'Bring the long lens', 'Sam', ?1, ?1),
			 ('e2', 'worship', 'Band night', '2026-12-13', '19:00', 'Sanctuary', '', 'Sam', ?1, ?1)`
		)
		.bind(AT)
		.run();
	await db
		.prepare(
			`INSERT INTO event_roles (id, event_id, name, needs, position) VALUES
			 ('r1', 'e1', 'Stall photos', 2, 0), ('r2', 'e2', 'Keys', 1, 0)`
		)
		.run();
	await db
		.prepare(
			`INSERT INTO event_assignments (id, event_id, role_id, person, source, added_by, at)
			 VALUES ('a1', 'e1', 'r1', 'SECRET-HOLDER Placeholder', 'assigned', 'Sam', ?1)`
		)
		.bind(AT)
		.run();
	return db;
}

/** The people the tests ask as: a coordinator, a volunteer, and so on. */
export const AS = {
	coordinator: { roles: ['coordinator'] as AnyRole[], rota: 'Sam', today: TODAY },
	// An AV volunteer (On rota in the Roster's AV column): gear and help cards are the AV team's.
	volunteer: { roles: ['volunteer', 'av:member'] as AnyRole[], rota: 'Jordan', today: TODAY },
	// A volunteer who is also a Creative member: the one kind of volunteer who can read shoots.
	creative: {
		roles: ['volunteer', 'av:member', 'creative:member'] as AnyRole[],
		rota: 'Jordan',
		today: TODAY
	},
	worship: { roles: ['guest', 'worship'] as AnyRole[], rota: null, today: TODAY },
	staff: { roles: ['guest', 'viewer'] as AnyRole[], rota: null, today: TODAY },
	// An editor off the rota (guides and checklists, no Sundays).
	editor: { roles: ['guest', 'editor'] as AnyRole[], rota: null, today: TODAY },
	// Creative team only, off the rota: their own courses, no AV checklists.
	creativeOnly: { roles: ['guest', 'creative:member'] as AnyRole[], rota: null, today: TODAY },
	nobody: { roles: [] as AnyRole[], rota: null, today: TODAY }
};
