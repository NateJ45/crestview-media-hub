// Team chat, step 3: Sunday crew rooms and the cover lines in them (docs/CHAT-PLAN.md "4. Sunday
// rooms"). Membership is read from the rota mirror on every check (never stored), phases come
// from crewRoomPhase, a young person stays out while chatMinors is off, and the cover lines name
// nobody and turn "covered" by themselves once the job is held. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { coverLines, crewOf, crewRoomId, parseCrewRoom } from '#lib/chat-crew.js';
import { NO_SHELF, isRoomId, placeWords, seenByWords, welcomePrompts } from '#lib/chat.js';
import { crewRoomPhase, crewWindow } from '#lib/service-day.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	crewLinksFor,
	listRooms,
	postMessage,
	type ChatViewer,
	type OkAccess
} from './chat';
import { crewCoverLines, crewFacts } from './chat-crew';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam Lee', ['volunteer', 'av:member']); // Traditional camera
const pat = v('Pat Kim', ['volunteer', 'av:member']); // Contemporary sound
const casey = v('Casey Fox', ['volunteer', 'creative:member']); // Photo, both services
const robin = v('Robin Ash', ['volunteer', 'av:member']); // not on that Sunday
const jordan = v('Jordan Bell', ['volunteer', 'coordinator']); // a leader

const SUNDAY = '2026-12-06';
const TRAD = crewRoomId(SUNDAY, 'Traditional');
const CONT = crewRoomId(SUNDAY, 'Contemporary');
// Church time is America/New_York (UTC-5 in December).
const at = (iso: string) => new Date(iso);
const WED = at('2026-12-02T15:00:00Z'); // Wednesday 10am: rooms open
const TUE = at('2026-12-01T15:00:00Z'); // the day before: not yet
const SUN_NOON = at('2026-12-06T17:00:00Z'); // Traditional packed down, Contemporary not yet
const NEXT_WED = at('2026-12-09T15:00:00Z'); // archived

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}

function seed(slots: Partial<Record<string, string>> = {}) {
	const s = {
		trad_stream: 'Jamie Cole',
		trad_sound: 'Alex Moore',
		trad_pro: 'Drew Park',
		trad_camera: 'Sam Lee',
		cont_sound: 'Pat Kim',
		cont_pro: 'Morgan Bay',
		photo: 'Casey Fox',
		video: null,
		...slots
	};
	db.raw
		.prepare(
			`INSERT INTO services (id, date, special, note, trad_stream, trad_sound, trad_pro, trad_camera,
			   cont_sound, cont_pro, photo, video, sort) VALUES ('s1', ?, 0, '', ?, ?, ?, ?, ?, ?, ?, ?, 1)`
		)
		.run(
			SUNDAY,
			s.trad_stream,
			s.trad_sound,
			s.trad_pro,
			s.trad_camera,
			s.cont_sound,
			s.cont_pro,
			s.photo,
			s.video
		);
	db.raw.prepare(`INSERT INTO meta (key, value) VALUES ('setup', ?)`).run(
		JSON.stringify({
			services: [
				{ name: 'Traditional', short: 'Trad', before: '9:30', after: '9:30' },
				{ name: 'Contemporary', short: 'Contemp', before: '11:00', after: '11:00' }
			],
			swapDate: null,
			coordinators: '',
			specials: []
		})
	);
}

const setSlot = (col: string, value: string) =>
	db.raw.prepare(`UPDATE services SET ${col} = ? WHERE id = 's1'`).run(value);

const declined = (slot: string) =>
	db.raw
		.prepare(`INSERT INTO declines (id, service_id, slot, person, at) VALUES (?, 's1', ?, ?, ?)`)
		.run(`d-${slot}`, slot, 'Someone Else', '2026-12-03T12:00:00Z');

const open = async (who: ChatViewer, room: string, now = WED) => {
	const a = await accessForRoom(db, who, room, now);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
};

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true });
	seed();
});

describe('crew room ids and words', () => {
	it('accepts only the two services on a real date shape', () => {
		expect(isRoomId(TRAD)).toBe(true);
		expect(isRoomId('sunday:2026-12-06:evening')).toBe(false);
		expect(isRoomId('sunday:12-06:traditional')).toBe(false);
		expect(parseCrewRoom(CONT)).toEqual({ date: SUNDAY, service: 'Contemporary' });
	});
	it('names no person in its place, reader or prompt words', () => {
		expect(placeWords({ kind: 'sunday', team: null })).toBe('in the Sunday crew room');
		expect(seenByWords({ kind: 'sunday', team: null })).toMatch(/crew on this service/);
		expect(welcomePrompts({ kind: 'sunday', team: null })).toContain('Running late?');
	});
});

describe('the crew room phases (service-day.ts)', () => {
	const trad = [{ name: 'Traditional', time: '9:30' }];
	it('opens the Wednesday before, goes read only after pack down, archives the Wednesday after', () => {
		expect(crewRoomPhase(TUE, SUNDAY, trad)).toBe('early');
		expect(crewRoomPhase(WED, SUNDAY, trad)).toBe('open');
		expect(crewRoomPhase(at('2026-12-06T14:00:00Z'), SUNDAY, trad)).toBe('open');
		expect(crewRoomPhase(SUN_NOON, SUNDAY, trad)).toBe('over');
		expect(crewRoomPhase(at('2026-12-08T15:00:00Z'), SUNDAY, trad)).toBe('over');
		expect(crewRoomPhase(NEXT_WED, SUNDAY, trad)).toBe('archived');
	});
	it('with no Setup time goes read only at midnight', () => {
		expect(crewRoomPhase(SUN_NOON, SUNDAY, [])).toBe('open');
		expect(crewRoomPhase(at('2026-12-07T15:00:00Z'), SUNDAY, [])).toBe('over');
	});
	it('a window covers exactly the dates whose rooms can show', () => {
		expect(crewWindow(WED)).toEqual({ from: '2026-11-30', to: SUNDAY });
	});
});

describe('who is in a crew room', () => {
	it('is the service slots plus Photo and Video, read from the mirror', () => {
		const slots = {
			tradStream: '',
			tradSound: '—',
			tradPro: 'Drew Park',
			tradCamera: 'Sam Lee',
			contSound: 'Pat Kim',
			contPro: '',
			photo: 'Casey Fox'
		};
		expect(crewOf(slots, 'Traditional').sort()).toEqual(['Casey Fox', 'Drew Park', 'Sam Lee']);
		expect(crewOf(slots, 'Contemporary').sort()).toEqual(['Casey Fox', 'Pat Kim']);
	});

	it('opens for the crew of that service and for leaders, not for others', async () => {
		expect((await accessForRoom(db, sam, TRAD, WED)).ok).toBe(true);
		expect((await accessForRoom(db, casey, TRAD, WED)).ok).toBe(true);
		expect((await accessForRoom(db, casey, CONT, WED)).ok).toBe(true);
		expect((await accessForRoom(db, jordan, CONT, WED)).ok).toBe(true);
		expect(await accessForRoom(db, pat, TRAD, WED)).toEqual({ ok: false, reason: 'forbidden' });
		expect(await accessForRoom(db, robin, TRAD, WED)).toEqual({ ok: false, reason: 'forbidden' });
	});

	it('follows the rota: a swap moves people in and out with nothing stored', async () => {
		setSlot('trad_camera', 'Robin Ash');
		expect((await accessForRoom(db, robin, TRAD, WED)).ok).toBe(true);
		expect((await accessForRoom(db, sam, TRAD, WED)).ok).toBe(false);
	});

	it('is closed before the Wednesday, and for a date with no service row', async () => {
		expect(await accessForRoom(db, sam, TRAD, TUE)).toEqual({ ok: false, reason: 'missing' });
		expect((await accessForRoom(db, jordan, 'sunday:2026-12-13:traditional', WED)).ok).toBe(false);
	});

	it('is refused for everyone while the switch is off', async () => {
		await settings({ teamChat: false });
		expect(await accessForRoom(db, sam, TRAD, WED)).toEqual({ ok: false, reason: 'off' });
		expect(await listRooms(db, sam, WED)).toBeNull();
		expect(await crewLinksFor(db, sam, WED)).toEqual([]);
	});

	it('keeps a young person on the crew out while chatMinors is off', async () => {
		db.raw
			.prepare(`INSERT INTO people (rota, sort, status, email) VALUES (?, 1, 'On rota', ?)`)
			.run('Sam Lee', 'sam@example.test');
		expect((await markMinor(db, 'Sam Lee', '2030-01', 'Pat')).ok).toBe(true);
		expect(await accessForRoom(db, sam, TRAD, WED)).toEqual({ ok: false, reason: 'minor' });
		await settings({ teamChat: true, chatMinors: true });
		expect((await accessForRoom(db, sam, TRAD, WED)).ok).toBe(true);
	});

	it('goes read only after pack down and archives for everyone but leaders', async () => {
		const after = await open(sam, TRAD, SUN_NOON);
		expect(after.mayPost).toBe(false);
		expect((await open(pat, CONT, SUN_NOON)).mayPost).toBe(true);
		const r = await postMessage(db, sam, after, 'Thanks all', SUN_NOON);
		expect(r).toEqual({ ok: false, reason: 'closed' });
		expect((await accessForRoom(db, sam, TRAD, NEXT_WED)).ok).toBe(false);
		const leader = await open(jordan, TRAD, NEXT_WED);
		expect(leader.mayPost).toBe(false);
	});

	it('takes a first post, which makes the room with no stored member list', async () => {
		const a = await open(sam, TRAD);
		const r = await postMessage(db, sam, a, 'Running ten minutes late', WED);
		expect(r.ok).toBe(true);
		const row = db.raw
			.prepare(`SELECT kind, team, title FROM chat_rooms WHERE id = ?`)
			.get(TRAD) as { kind: string; team: string | null; title: string };
		expect(row).toEqual({ kind: 'sunday', team: null, title: 'Traditional, Dec 6' });
	});
});

describe('the rail and the links', () => {
	it('lists the crew rooms a person is on, first, with service and time', async () => {
		const list = (await listRooms(db, sam, WED, NO_SHELF))!;
		expect(list.rooms[0]).toMatchObject({
			id: TRAD,
			kind: 'sunday',
			sunday: { service: 'Traditional', date: SUNDAY, time: '9:30', phase: 'open' }
		});
		expect(list.rooms.some((r) => r.id === CONT)).toBe(false);
		const lead = (await listRooms(db, jordan, WED, NO_SHELF))!;
		expect(lead.rooms.filter((r) => r.kind === 'sunday').map((r) => r.id)).toEqual([TRAD, CONT]);
	});

	// Shelved (SHELVED_ROOMS, 2026-12-06): no crew room in the list or the links by itself, while
	// the room's own door still opens for an old link.
	it('lists and links no crew room while the kind is shelved, and the door still opens', async () => {
		for (const who of [sam, jordan]) {
			const list = (await listRooms(db, who, WED))!;
			expect(list.rooms.some((r) => r.kind === 'sunday')).toBe(false);
			expect(await crewLinksFor(db, who, WED)).toEqual([]);
		}
		expect((await accessForRoom(db, sam, TRAD, WED)).ok).toBe(true);
	});

	it('drops a room from the rail once it archives', async () => {
		const list = (await listRooms(db, jordan, NEXT_WED))!;
		expect(list.rooms.some((r) => r.kind === 'sunday')).toBe(false);
	});

	it('marks the links a person is crew on', async () => {
		expect(await crewLinksFor(db, sam, WED, NO_SHELF)).toEqual([
			{ id: TRAD, service: 'Traditional', date: SUNDAY, time: '9:30', phase: 'open', mine: true }
		]);
		const lead = await crewLinksFor(db, jordan, WED, NO_SHELF);
		expect(lead.map((l) => l.mine)).toEqual([false, false]);
	});
});

describe('cover lines', () => {
	it('says a job is open, in Sheet order, naming nobody', async () => {
		setSlot('trad_camera', '');
		const f = (await crewFacts(db, TRAD, WED))!;
		const lines = await crewCoverLines(db, f);
		expect(lines).toEqual([
			expect.objectContaining({
				slot: 'tradCamera',
				state: 'open',
				words: 'A camera spot is open on Sunday'
			})
		]);
		expect(JSON.stringify(lines)).not.toMatch(/Sam|Someone/);
	});

	it('turns covered by itself once a handed-back job is held, and never names who', async () => {
		declined('tradCamera');
		setSlot('trad_camera', '');
		let lines = await crewCoverLines(db, (await crewFacts(db, TRAD, WED))!);
		expect(lines[0].state).toBe('open');
		setSlot('trad_camera', 'Robin Ash');
		lines = await crewCoverLines(db, (await crewFacts(db, TRAD, WED))!);
		expect(lines).toEqual([
			expect.objectContaining({ slot: 'tradCamera', state: 'covered', words: 'Camera is covered' })
		]);
		expect(JSON.stringify(lines)).not.toMatch(/Robin|Someone|Sam/);
	});

	it('keeps to its own service, skips "not needed", and leaves Photo and Video out', () => {
		const slots = {
			tradStream: '—',
			tradSound: 'Alex Moore',
			tradPro: '',
			tradCamera: 'Sam Lee',
			contSound: '',
			contPro: 'Morgan Bay',
			photo: ''
		};
		expect(coverLines(slots, 'Traditional', SUNDAY, new Set()).map((l) => l.words)).toEqual([
			'A ProPresenter spot is open on Sunday'
		]);
		expect(coverLines(slots, 'Contemporary', SUNDAY, new Set()).map((l) => l.slot)).toEqual([
			'contSound'
		]);
	});
});
