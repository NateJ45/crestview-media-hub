// Who a help card can name today: the people on its job at the service that is on or next, then the
// team's leaders, and a button only where this viewer could already reach them (a number the
// directory shows them, or a message Chat would open). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { SPECIAL_SERVICE } from '#lib/catalog.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { openDm, saveChatPrefs, type ChatViewer } from './chat';
import { helpPeople } from './help-people';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';
import { seedRota } from './rota-seed.testutil';
import { fixtureSnapshot } from './sheet';

// Sunday 22 November 2026: Traditional at 9:30 (Pat on sound, Morgan on the stream), Contemporary at
// 11:00 (Jordan on sound), Casey on photo all day. Morgan and Alex lead the team here.
const SALT = 'salt';
const at = (time: string) => new Date(`2026-11-22T${time}:00-05:00`);
const v = (rota: string, roles: AnyRole[] = ['volunteer', 'av:member']): ChatViewer => ({
	key: rota,
	rota,
	roles
});
const sam = v('Sam');

let db: ReturnType<typeof memoryD1>;
const settings = (over: Partial<HubSettings>) =>
	saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Alex');
const share = (person: string, phone: string, show = 1) =>
	db.raw
		.prepare(`INSERT INTO profiles (person, phone, show_phone, updated_at) VALUES (?, ?, ?, 'x')`)
		.run(person, phone, show);
const who = (
	viewer = sam,
	time = '09:10',
	run: { serviceId: string; service: string } | null = null
) => helpPeople(db, viewer, { salt: SALT, now: at(time), run });
const rows = (list: { name: string; here: string }[]) => list.map((p) => `${p.name}: ${p.here}`);

beforeEach(async () => {
	db = memoryD1();
	const snap = fixtureSnapshot();
	snap.setup.coordinators = 'Morgan and Alex';
	await seedRota(db, snap);
	await settings({ teamChat: true, chatDirect: true });
});

describe('who is named', () => {
	it('names the person on the job at the next service, then the leaders, the serving one first', async () => {
		const { by } = await who();
		expect(rows(by.sound)).toEqual([
			'Pat: On Sound at 9:30 am',
			'Morgan: Leader, on Stream at 9:30 am',
			'Alex: Leader'
		]);
		// A leader on the job itself is one row, not two.
		expect(rows(by.stream)).toEqual(['Morgan: Leader, on Stream at 9:30 am', 'Alex: Leader']);
		expect(rows(by.any)).toEqual(['Morgan: Leader, on Stream at 9:30 am', 'Alex: Leader']);
	});

	it('moves to the next service when the first is done, a leader who served earlier before one not on at all', async () => {
		const { by } = await who(sam, '10:50');
		expect(rows(by.sound)).toEqual([
			'Jordan: On Sound at 11:00 am',
			'Morgan: Leader',
			'Alex: Leader'
		]);
		expect(rows(by.photo)[0]).toBe('Casey: On Photo today');
	});

	it('a live run says which service is on, whatever the clock says', async () => {
		const run = { serviceId: '2026-11-22', service: 'Contemporary' };
		const id = db.raw.prepare(`SELECT id FROM services WHERE date = '2026-11-22'`).get() as {
			id: string;
		};
		const { by } = await who(sam, '09:10', { ...run, serviceId: id.id });
		expect(by.sound[0].name).toBe('Jordan');
	});

	it('on Christmas Eve names who is at the service that is next, and never calls it Traditional', async () => {
		// Two services of one name that day, both on the Traditional seats: Pat then Robin on sound.
		const eve = (time: string) =>
			helpPeople(db, sam, { salt: SALT, now: new Date(`2026-12-24T${time}:00-05:00`) });
		const early = await eve('16:30');
		expect(rows(early.by.sound)).toEqual([
			'Pat: On Sound at 5:00 pm',
			'Morgan: Leader, on Stream at 5:00 pm',
			'Alex: Leader'
		]);
		expect(rows(early.by.cam)[0]).toBe('Lee: On Camera at 5:00 pm');
		const late = await eve('22:30');
		expect(rows(late.by.sound)).toEqual([
			'Robin: On Sound at 11:00 pm',
			'Morgan: Leader',
			'Alex: Leader'
		]);
		// A live run of the late one, still at half past four: its own people.
		const run = { serviceId: '2026-12-24#2', service: SPECIAL_SERVICE };
		const live = await helpPeople(db, sam, {
			salt: SALT,
			now: new Date('2026-12-24T16:30:00-05:00'),
			run
		});
		expect(live.by.sound[0].name).toBe('Robin');
		expect(JSON.stringify([early, late, live])).not.toMatch(/Traditional|Contemporary/);
	});

	it('names only the leaders once the day is over, and on a day with no service', async () => {
		expect(rows((await who(sam, '20:00')).by.sound)).toEqual(['Alex: Leader', 'Morgan: Leader']);
		const friday = await helpPeople(db, sam, {
			salt: SALT,
			now: new Date('2026-11-20T09:00:00-05:00')
		});
		expect(rows(friday.by.sound)).toEqual(['Alex: Leader', 'Morgan: Leader']);
	});

	it('never lists the viewer to themselves', async () => {
		expect((await who(v('Pat'))).by.sound.map((p) => p.name)).toEqual(['Morgan', 'Alex']);
	});
});

describe('how they can be reached', () => {
	it('gives a number only when it is shared and this viewer has the directory', async () => {
		share('Pat', '555 0100');
		share('Alex', '555 0101', 0);
		const { by } = await who();
		expect(by.sound.map((p) => p.phone)).toEqual(['555 0100', '', '']);
		const noDirectory = await who(v('Robin', ['av:member']));
		expect(JSON.stringify(noDirectory)).not.toContain('555');
	});

	it('offers Write only where a message would open, and says the same as the press', async () => {
		await markMinor(db, 'Pat', '2028-06', 'test', at('09:00'));
		await saveChatPrefs(db, v('Morgan'), { dmFrom: 'leaders' });
		const { by, ask } = await who();
		expect(by.sound.map((p) => [p.name, !!p.pid])).toEqual([
			['Pat', false],
			['Morgan', false],
			['Alex', true]
		]);
		expect(ask).toBe(true);
		for (const [name, ok] of [
			['Pat', false],
			['Morgan', false],
			['Alex', true]
		] as const)
			expect((await openDm(db, sam, [name], '')).ok).toBe(ok);
	});

	it('names people with no button at all while chat is off', async () => {
		await settings({ teamChat: false });
		const r = await who();
		expect(r.by.sound.map((p) => p.name)).toEqual(['Pat', 'Morgan', 'Alex']);
		expect(r.by.sound.some((p) => p.pid || p.phone)).toBe(false);
		expect(r.ask).toBe(false);
	});

	it('never gives a leader "Ask the leaders"', async () => {
		expect((await who(v('Alex', ['volunteer', 'av:member', 'coordinator']))).ask).toBe(false);
	});
});
