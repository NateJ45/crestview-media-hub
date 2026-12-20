// Creative emails (docs/REFERENCE.md "Creative emails"): off writes and sends nothing, the
// shoot-week email goes once and only in a week with a shoot, a linked child's goes to the
// guardian, leader alerts go to Creative leads once with no backlog. Fake fetch only;
// placeholder names and example.org.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot } from '../rota-types';
import {
	creativeReaders,
	runCreativeMail,
	shootWeekMail,
	type CreativeMailEnv
} from './creative-mail';
import { seedRota } from './rota-seed.testutil';
import { memoryD1 } from './d1-sqlite.testutil';

const ENV: CreativeMailEnv = {
	CREATIVE_EMAILS: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as CreativeMailEnv;

// 2027-03-03 is a Wednesday; 15:00 UTC is 10 am at the church.
const WED = new Date('2027-03-03T15:00:00Z');
const THU = new Date('2027-03-04T15:00:00Z');

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;

const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		from: string;
		to: string[];
		subject: string;
		text: string;
	}[];
const run = (now = WED, env = ENV) =>
	runCreativeMail(db, env, now, { fetch: fetcher as unknown as typeof fetch });
const rows = async () => (await db.prepare(`SELECT * FROM creative_mail`).all()).results;

const person = (rota: string, extra: Partial<Person> = {}): Person => ({
	...(structuredClone((fixture as unknown as Snapshot).people[0]) as Person),
	rota,
	full: `${rota} Example`,
	status: 'Not on rota',
	email: `${rota.toLowerCase()}@example.org`,
	creativeRota: true,
	...extra
});

async function addShoot(date: string, status = 'open') {
	await db
		.prepare(
			`INSERT INTO shoots (id, date, start, title, place, kind, needs, brief, status, created_by, created_at, updated_at)
			 VALUES (?, ?, '18:00', 'Choir night', 'Hall', 'photo', 2, '', ?, 'Pat', ?1, ?1)`
		)
		.bind(crypto.randomUUID(), date, status)
		.run();
}

const lead = () =>
	db
		.prepare(
			`INSERT INTO team_members (team, level, subject, kind, name, granted_by, granted_at)
			 VALUES ('creative', 'lead', 'Jordan', 'rota', 'Jordan', 'Pat', '2027-01-01')`
		)
		.run();

async function decline(id: string, at: Date, slot = 'photo') {
	const s = await db
		.prepare(`SELECT id FROM services WHERE date >= '2027-03-04' ORDER BY date LIMIT 1`)
		.first<{ id: string }>();
	await db
		.prepare(
			`INSERT INTO declines (id, service_id, slot, person, suggested, at) VALUES (?, ?, ?, 'Sam', '', ?)`
		)
		.bind(id, s!.id, slot, at.toISOString())
		.run();
}

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [person('Sam'), person('Jordan'), person('Alex', { creativeRota: false })];
	snap.services = [{ ...snap.services[0], id: 'r1', date: '2027-03-07', away: [] }];
	snap.services[0].slots = { ...snap.services[0].slots, photo: 'Sam', video: '' };
	await seedRota(db, snap);
});

describe('off', () => {
	it('writes and sends nothing without the switch or a sender', async () => {
		await addShoot('2027-03-06');
		expect(await run(WED, { ...ENV, CREATIVE_EMAILS: 'yes' })).toBe(0);
		expect(await run(WED, { ...ENV, MAIL_API_KEY: '' })).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
		expect(await rows()).toEqual([]);
	});
});

describe('shoot week', () => {
	it('goes once to Creative people, with the shoot and their own Sunday slot', async () => {
		await addShoot('2027-03-06');
		expect(await run()).toBe(2);
		expect(await run()).toBe(0);
		const mails = sent();
		expect(mails.map((m) => m.to[0]).sort()).toEqual(['jordan@example.org', 'sam@example.org']);
		const sam = mails.find((m) => m.to[0] === 'sam@example.org')!;
		expect(sam.from).toBe('"Crestview Creative team" <media@example.org>');
		expect(sam.text).toContain('Choir night');
		expect(sam.text).toContain('https://hub.example.org/my/shoots');
		expect(sam.text).toContain('YOUR SUNDAY');
		expect(sam.text).toMatch(/Photo on /);
	});

	it('goes every Wednesday even with no shoot: own Sundays and open cover', async () => {
		await addShoot('2027-03-06', 'archived');
		await addShoot('2027-03-06', 'done');
		await addShoot('2027-03-12');
		expect(await run()).toBe(2);
		const mails = sent();
		const sam = mails.find((m) => m.to[0] === 'sam@example.org')!;
		const jordan = mails.find((m) => m.to[0] === 'jordan@example.org')!;
		expect(sam.subject).toBe('Your Creative week');
		expect(sam.text).not.toContain('Choir night');
		expect(sam.text).toMatch(/Photo on /);
		expect(sam.text).toContain('Video on March 7');
		expect(jordan.text).not.toContain('YOUR SUNDAY');
		expect(jordan.text).toContain('Photo: 1 of 1 Sundays have someone');
		expect(sam.text).not.toContain('Sam Example');
	});

	it('sends nothing on another day, or when there is nothing to say', async () => {
		await addShoot('2027-03-06');
		expect(await run(THU)).toBe(0);
		const empty = { from: '2027-03-03', shoots: [], slots: [], open: [] };
		const reader = { person: 'Sam', rota: 'Sam', to: 'sam@example.org' };
		expect(shootWeekMail(empty, reader, 'https://hub.example.org')).toBeNull();
	});

	it('honours test mode', async () => {
		await addShoot('2027-03-06');
		await run(WED, { ...ENV, MAIL_TEST_TO: 'tester@example.org' });
		expect(new Set(sent().map((m) => m.to[0]))).toEqual(new Set(['tester@example.org']));
	});

	it('tries a failed send again later, a few times at most', async () => {
		await addShoot('2027-03-06');
		fetcher.mockImplementation(async () => new Response('no', { status: 500 }));
		vi.spyOn(console, 'error').mockImplementation(() => {});
		for (let i = 0; i < 6; i++) await run(new Date(WED.getTime() + i * 20 * 60_000));
		expect(fetcher).toHaveBeenCalledTimes(6);
	});

	it("sends a linked child's to the guardian", async () => {
		await db.prepare(`UPDATE people SET email = '' WHERE rota = 'Sam'`).run();
		expect((await creativeReaders(db, ENV)).map((r) => r.rota)).toEqual(['Jordan']);
		await db
			.prepare(
				`INSERT INTO guardian_links (guardian_rota, guardian_email, child, state, asked_name, jobs, asked_by, asked_at)
				 VALUES ('', 'parent@example.org', 'Sam', 'linked', 'Sam', '', 'x', '2027-01-01')`
			)
			.run();
		await addShoot('2027-03-06');
		await run();
		const mail = sent().find((m) => m.to[0] === 'parent@example.org')!;
		expect(mail.subject.startsWith('For Sam: ')).toBe(true);
	});
});

describe('leader alerts', () => {
	it('go to the Creative leads once, and never for what was there before', async () => {
		await lead();
		await decline('old', new Date(THU.getTime() - 3600_000));
		expect(await run(THU)).toBe(0);
		await decline('new', new Date(THU.getTime() + 60_000));
		const later = new Date(THU.getTime() + 300_000);
		expect(await run(later)).toBe(1);
		expect(await run(later)).toBe(0);
		expect(sent()[0].to).toEqual(['jordan@example.org']);
		expect(sent()[0].text).toContain("Sam can't make Photo");
	});

	it("never carry an AV job someone can't make: that is the AV leaders' alert", async () => {
		await lead();
		expect(await run(THU)).toBe(0);
		await decline('av', new Date(THU.getTime() + 60_000), 'tradSound');
		expect(await run(new Date(THU.getTime() + 300_000))).toBe(0);
		expect(sent()).toEqual([]);
	});

	it('marks an existing away clash as seen, then tells about a new one', async () => {
		await lead();
		await db.prepare(`INSERT INTO away (service_id, person) VALUES ('r1', 'Sam')`).run();
		expect(await run(THU)).toBe(0);
		await db.prepare(`UPDATE services SET video = 'Jordan' WHERE id = 'r1'`).run();
		await db.prepare(`INSERT INTO away (service_id, person) VALUES ('r1', 'Jordan')`).run();
		expect(await run(new Date(THU.getTime() + 300_000))).toBe(1);
		expect(sent()[0].text).toContain('Jordan is down for Video');
	});
});
