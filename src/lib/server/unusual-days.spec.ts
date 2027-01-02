// The days the rota does not have every week, from start to finish (docs/FEATURE-RULES.md "Added
// services"): a special on a weekday evening, one taken away and brought back, a dropout the night
// before and an hour before, two services on one special day, and people on two jobs, on a team added
// in the hub and on no rota. Each goes through the hub's real five-minute job with the clock moved, and
// reads what a person would: the emails, the bell, the phone notice, home, the service page, "Needs
// you", search, the calendar and the recap. Nothing is sent. Placeholder names.
import { afterEach, expect, it } from 'vitest';
import {
	AV_LEAD,
	church,
	closeChurch,
	CREATIVE_LEAD,
	type Church,
	type Mail
} from './unusual-days.testutil';

afterEach(closeChurch);
const LONG = 120_000;
const FIVE = 'Christmas Eve 5:00 pm';
const ELEVEN = 'Christmas Eve 11:00 pm';
const EVE = '2026-12-24';
const LATE = '2026-12-24#2';

const to = (mail: readonly Mail[], person: string) =>
	mail.filter((m) => m.to === `${person.toLowerCase()}@example.com`);
const subjects = (mail: readonly Mail[]) => mail.map((m) => `${m.to.split('@')[0]}: ${m.subject}`);

/** Words about a special never name the service its seats belong to, nor call a weekday a Sunday. */
const SEAT = /Traditional|Contemporary|Both sanctuaries|Special service|this Sunday|Your Sunday/;
async function readsRight(c: Church, people: string[], date: string) {
	for (const m of c.mail) expect(`${m.subject}\n${m.text}\n${m.html}\n${m.ics}`).not.toMatch(SEAT);
	for (const p of people) {
		const bell = (await c.bell(p)).filter((i) => !['badge', 'level'].includes(i.kind));
		expect(JSON.stringify([bell, await c.phone(p)])).not.toMatch(SEAT);
		expect(await c.feed(p)).not.toMatch(SEAT);
		const about = (await c.search(p)).filter((l) => l.includes('Dec 24') || l.includes('Dec 22'));
		expect(about.join('\n')).not.toMatch(SEAT);
		const page = await c.page(p, date);
		const said = [
			page.header.you,
			page.header.line,
			page.times,
			page.yours?.rota.map((r) => r.jobs)
		];
		expect(JSON.stringify(said)).not.toMatch(SEAT);
	}
	expect((await c.queue()).join('\n')).not.toMatch(SEAT);
}

async function add(c: Church, name: string, date: string, times: string, type: 'trad' | 'cont') {
	const by = AV_LEAD;
	expect(await c.act({ action: 'addSpecialService', by, date, name, times, type })).toMatchObject({
		ok: true
	});
}
async function put(c: Church, id: string, people: Record<string, string>) {
	for (const [slot, value] of Object.entries(people))
		expect(
			await c.act({ action: 'setSlot', by: AV_LEAD, id, slot: slot as 'tradSound', value })
		).toMatchObject({ ok: true });
}
/** Two services on Christmas Eve; Sam is on two jobs at the first and one at the second. */
async function christmasEve(start: string) {
	const c = await church(start);
	await add(c, 'Christmas Eve', EVE, '5:00 pm', 'trad');
	await add(c, 'Christmas Eve', EVE, '11:00 pm', 'trad');
	await put(c, EVE, {
		tradSound: 'Sam',
		tradPro: 'Sam',
		tradStream: 'Riley',
		tradCamera: AV_LEAD,
		photo: 'Lee'
	});
	await put(c, LATE, { tradSound: 'Sam', tradStream: 'Jordan' });
	return c;
}
const drop = async (c: Church, act: object) =>
	expect(await c.act({ by: AV_LEAD, ...act } as never)).toMatchObject({ ok: true });

it(
	'a special on a Tuesday evening, from adding it to the recap',
	async () => {
		const c = await church('2026-12-14 10:00');
		const id = '2026-12-22';
		await add(c, 'Carol service', id, '7:00 pm', 'cont');
		// Adding it tells nobody.
		expect(subjects(await c.at('2026-12-14 11:00')).filter((s) => !s.startsWith('pat'))).toEqual(
			[]
		);
		await put(c, id, { contSound: 'Sam', contPro: 'Jordan', photo: 'Lee' });

		const told = await c.at('2026-12-14 12:00');
		expect(subjects(told).sort()).toEqual(
			['jordan', 'lee', 'sam'].map((p) => `${p}: Your Tuesday, December 22 changed`)
		);
		const [sam] = to(told, 'Sam');
		expect(sam.text).toContain(
			'Tue, Dec 22: you are now on Sound, Carol service 7:00 pm. New on your schedule.'
		);
		// One room for the whole service, the band's room here, and the photographer is told the same one.
		expect(sam.text).toContain('- Sound, Carol service, 7:00 pm, Middle Sanctuary');
		expect(to(told, 'Lee')[0].text).toContain('- Photo, Carol service, 7:00 pm, Middle Sanctuary');
		expect(sam.ics).toContain('SUMMARY:Crestview: Sound\\, Carol service\\, 7:00 pm');
		expect(await c.phone('Sam')).toContain(
			'Tue, Dec 22: you are now on Sound, Carol service 7:00 pm | New on your schedule.'
		);
		const page = await c.page('Sam', id);
		expect(page.header.line).toBe('Carol service, 7:00 pm');
		expect(page.people!.services.map((s) => [s.title, s.room])).toEqual([
			['Carol service, 7:00 pm', 'Middle Sanctuary']
		]);
		expect(page.times!.services[0].room).toBe('Middle Sanctuary');
		expect(page.yours!.rota[0].jobs).toMatchObject([
			{ job: 'Sound', service: 'Carol service 7:00 pm', room: 'Middle Sanctuary' }
		]);
		expect((await c.home('Sam')).cards[0].jobs[0].room).toBe('Middle Sanctuary');

		// The reminder two days before, and nothing more on the day or after it.
		expect(subjects(await c.at('2026-12-20 18:00')).sort()).toEqual(
			['jordan', 'lee', 'sam'].map((p) => `${p}: Your jobs this Tuesday, December 22`)
		);
		for (const when of [
			'2026-12-21 18:00',
			'2026-12-22 10:00',
			'2026-12-22 18:30',
			'2026-12-23 10:00'
		])
			expect(subjects(await c.at(when)).filter((s) => !s.startsWith('pat'))).toEqual([]);
		await readsRight(c, ['Sam', 'Jordan', 'Lee', AV_LEAD], id);
		const { gatherRecap } = await import('./recap');
		const recap = await gatherRecap(c.db, id, '2026-12-23', async () => null);
		expect(recap!.served.map((p) => [p.person, p.jobs])).toEqual([
			['Jordan', [{ role: 'ProPresenter', service: 'Carol service 7:00 pm' }]],
			['Lee', [{ role: 'Photo', service: 'Carol service 7:00 pm' }]],
			['Sam', [{ role: 'Sound', service: 'Carol service 7:00 pm' }]]
		]);
	},
	LONG
);

it(
	'a service deleted after people said yes, then brought back',
	async () => {
		const c = await christmasEve('2026-12-19 10:00');
		await c.at('2026-12-19 11:00');
		for (const p of ['Sam', 'Riley', 'Lee'])
			expect(await c.yes(p, EVE)).toMatchObject({ ok: true });
		const { findService } = await import('./service-acts-read');
		const key = `${EVE}|special`;
		const { stamp } = (await findService(c.db, key, new Date()))!;
		await drop(c, { action: 'deleteService', key, stamp });

		// Nobody is told, and it is gone from every screen; the other service of the day stays.
		expect(subjects(await c.at('2026-12-19 12:00'))).toEqual([]);
		expect((await c.home('Sam')).cards.map((x) => x.id)).toEqual([LATE]);
		expect((await c.home('Riley')).cards).toEqual([]);
		expect(await c.feed('Sam')).not.toContain('5:00 pm');
		// Nor does the bell or the phone still say they are on it.
		for (const p of ['Sam', 'Riley'])
			expect(JSON.stringify([await c.bell(p), await c.phone(p)])).not.toContain(FIVE);
		expect((await c.queue()).join('\n')).not.toContain(FIVE);
		expect((await c.page('Sam', EVE)).header.line).toBe('Christmas Eve, 11:00 pm');
		expect(await c.cant('Riley', EVE)).toEqual({
			ok: false,
			message: 'That service is no longer on the rota.'
		});

		const act = c.db.raw.prepare('SELECT id FROM service_acts ORDER BY id DESC').get() as {
			id: number;
		};
		await drop(c, { action: 'undoServiceAct', id: act.id });
		expect(subjects(await c.at('2026-12-19 13:00'))).toEqual([]);
		// Back with its people and their answers, and first again: it starts first.
		const cards = (await c.home('Sam')).cards;
		expect(cards.map((x) => [x.id, x.confirmed])).toEqual([
			[EVE, true],
			[LATE, false]
		]);
		const page = await c.page('Riley', EVE);
		expect(page.header.line).toBe('Christmas Eve, 5:00 pm and Christmas Eve, 11:00 pm');
		expect(page.people!.services.map((s) => [s.title, s.yes])).toEqual([
			['Christmas Eve, 5:00 pm', 4],
			['Christmas Eve, 11:00 pm', 0]
		]);
		const reminded = await c.at('2026-12-22 18:00');
		expect(to(reminded, 'Riley').map((m) => m.subject)).toEqual([
			'Your jobs this Thursday, December 24'
		]);
		await readsRight(c, ['Sam', 'Riley', 'Jordan', AV_LEAD], EVE);
	},
	LONG
);

it(
	'a dropout the night before, and one an hour before',
	async () => {
		const c = await christmasEve('2026-12-19 10:00');
		await c.at('2026-12-22 18:00');
		await c.at('2026-12-23 19:30');

		let from = c.mail.length;
		expect(await c.cant('Riley', EVE)).toMatchObject({ ok: true });
		// The AV leader at once, and only them; the Creative leader hears about Photo at the next pull.
		expect(subjects(c.mail.slice(from)).map((s) => s.split(':')[0])).toEqual(['pat']);
		expect(c.mail.at(-1)!.text).toContain(`Stream, ${FIVE}`);
		from = c.mail.length;
		expect(await c.cant('Lee', EVE)).toMatchObject({ ok: true });
		expect(c.mail.length).toBe(from);
		const photo = await c.at('2026-12-23 19:35');
		expect(subjects(photo)).toEqual([
			`${CREATIVE_LEAD.toLowerCase()}: Cover needed: Photo, ${FIVE}, December 24`
		]);
		expect(await c.queue()).toContain(`Riley can't make ${EVE} | Stream, ${FIVE}. Find cover.`);
		expect((await c.queue()).join('\n')).not.toContain('Photo');
		expect(await c.phone(AV_LEAD)).toContain(
			"Someone can't make a service | Can you help find cover for Thu, Dec 24?"
		);
		expect((await c.home('Riley')).handed).toMatchObject([
			{ role: 'Stream', when: 'Christmas Eve, 5:00 pm' }
		]);

		// An hour before: Sam is off both jobs at 5:00 and still on at 11:00.
		c.clock('2026-12-24 16:00');
		from = c.mail.length;
		expect(await c.cant('Sam', EVE)).toMatchObject({ ok: true });
		expect(subjects(c.mail.slice(from))).toEqual(['pat: 2 jobs are open on December 24']);
		expect(c.mail.at(-1)!.text).toContain(`Sound, ${FIVE} and ProPresenter, ${FIVE} are open`);
		const queue = await c.queue();
		expect(queue).toContain(`Sam can't make ${EVE} | Sound, ${FIVE}. Find cover.`);
		expect(queue).toContain(`Sam can't make ${EVE} | ProPresenter, ${FIVE}. Find cover.`);
		const cards = (await c.home('Sam')).cards.filter((x) => x.jobs.length);
		expect(cards.map((x) => x.id)).toEqual([LATE]);
		const page = await c.page('Sam', EVE);
		const at5 = page.people!.services[0].cards.find((x) => x.team === 'av')!.seats;
		expect(at5.map((s) => [s.job, s.name])).toEqual([
			['Stream', ''],
			['Sound', ''],
			['ProPresenter', ''],
			['Camera', AV_LEAD]
		]);
		await readsRight(c, ['Sam', 'Riley', 'Lee', AV_LEAD, CREATIVE_LEAD], EVE);
	},
	LONG
);

it(
	'two services on one special day are told apart everywhere',
	async () => {
		const c = await christmasEve('2026-12-18 10:00');
		const told = to(await c.at('2026-12-18 11:00'), 'Sam');
		// One email for the day, naming each service with its time.
		expect(told).toHaveLength(1);
		for (const line of [
			'Sound, Christmas Eve, 5:00 pm',
			'ProPresenter, Christmas Eve, 5:00 pm',
			'Sound, Christmas Eve, 11:00 pm'
		])
			expect(told[0].text).toContain(`- ${line}, Main Sanctuary`);
		expect(told[0].ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
		const queue = (await c.queue()).map((l) => l.split(' is open')[0]);
		expect(queue).toEqual([`ProPresenter, ${ELEVEN}`, `Camera, ${ELEVEN}`]);
		expect((await c.search('Sam')).filter((l) => l.includes('You: '))).toEqual([
			`Thu, Dec 24 | You: Sound, ${FIVE} and ProPresenter, ${FIVE} | Christmas Eve, 5:00 pm`,
			`Thu, Dec 24 | You: Sound, ${ELEVEN} | Christmas Eve, 11:00 pm`
		]);
		// Asked about each of them, with its own answer.
		const asked = async () =>
			(await c.bell('Sam')).filter((i) => i.kind === 'confirm').map((i) => [i.title, i.detail]);
		const both = [
			['Will you be there Thu, Dec 24?', `Sound, ${FIVE} and ProPresenter, ${FIVE}.`],
			['Will you be there Thu, Dec 24?', `Sound, ${ELEVEN}.`]
		];
		expect((await asked()).sort()).toEqual([...both].sort());
		expect((await c.phone('Sam')).filter((l) => l.startsWith('Will you be there'))).toHaveLength(2);
		// A yes to one is not a yes to the other.
		await c.yes('Sam', LATE);
		expect((await c.home('Sam')).cards.map((x) => x.confirmed)).toEqual([false, true]);
		expect((await asked()).filter(([t]) => t.startsWith('Will you'))).toEqual([both[0]]);
		// Health lists the same job open at both, each by its own name.
		await put(c, EVE, { tradCamera: '' });
		expect(
			(await c.queue()).filter((l) => l.startsWith('Camera')).map((l) => l.split(' is open')[0])
		).toEqual([`Camera, ${FIVE}`, `Camera, ${ELEVEN}`]);
		await readsRight(c, ['Sam', 'Jordan', AV_LEAD], EVE);
	},
	LONG
);

it(
	'one reminder for the day, however many services someone is on',
	async () => {
		const c = await christmasEve('2026-12-18 10:00');
		await c.at('2026-12-18 11:00');
		expect(
			subjects(await c.at('2026-12-22 08:55', 1)).filter((s) => s.includes('Your jobs'))
		).toEqual([]);
		const told = (await c.at('2026-12-22 09:05')).filter((m) => m.subject.startsWith('Your jobs'));
		expect(subjects(told).sort()).toEqual(
			['jordan', 'lee', 'pat', 'riley', 'sam'].map(
				(p) => `${p}: Your jobs this Thursday, December 24`
			)
		);
		// Sam's covers both: each service with its own jobs, time, room and answers.
		const [sam] = to(told, 'Sam');
		const [first, second = ''] = sam.text.split(/^CHRISTMAS EVE, 11:00 PM$/m);
		expect(first).toContain('- Sound, Christmas Eve, 5:00 pm, Main Sanctuary');
		expect(first).toContain('- ProPresenter, Christmas Eve, 5:00 pm, Main Sanctuary');
		expect(second).toContain('- Sound, Christmas Eve, 11:00 pm, Main Sanctuary');
		const { verifyToken } = await import('./go-links');
		for (const kind of ['confirm', 'cant', 'checklist'] as const) {
			const tokens = [...sam.text.matchAll(new RegExp(`/go/${kind}/([\\w.-]+)`, 'g'))].map(
				(m) => m[1]
			);
			const ids = await Promise.all(
				tokens.map(async (t) => {
					const r = await verifyToken(
						(c.env as { LINK_SECRET: string }).LINK_SECRET,
						kind,
						t,
						Date.now()
					);
					return r.ok ? r.payload.service : r.reason;
				})
			);
			expect(ids).toEqual([EVE, LATE]);
		}
		expect(sam.ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
		// One service: the email as it always was.
		const [riley] = to(told, 'Riley');
		expect(riley.text).not.toMatch(/two services|I'll be there/);
		expect(riley.text.match(/I can't make it:/g)).toHaveLength(1);
		// Once only; put on a second service after it went, they are reminded of that one alone.
		expect(subjects(await c.at('2026-12-22 09:30')).filter((s) => s.includes('Your jobs'))).toEqual(
			[]
		);
		await put(c, LATE, { tradPro: 'Riley' });
		const later = (await c.at('2026-12-22 10:30')).filter((m) => m.subject.startsWith('Your jobs'));
		expect(subjects(later)).toEqual(['riley: Your jobs this Thursday, December 24']);
		expect(later[0].text).toContain('ProPresenter, Christmas Eve, 11:00 pm');
		expect(later[0].text).not.toContain('5:00 pm');
		await readsRight(c, ['Sam', 'Riley'], EVE);
	},
	LONG
);

it(
	'an open job at a special is listed until that service is over',
	async () => {
		const c = await christmasEve('2026-12-19 10:00');
		await put(c, EVE, { tradCamera: '' });
		const { takeSlot } = await import('./slot-offers');
		const { askToCover } = await import('./requests');
		const { openSlots } = await import('./db');
		const { loadOpenRoles } = await import('./public-sunday');
		const camera = async () => ({
			home: (await c.home('Casey')).open
				.filter((j) => j.slot === 'tradCamera')
				.map((j) => j.serviceId),
			all: (await openSlots(c.db, EVE, 1)).filter((j) => j.slot === 'tradCamera').map((j) => j.id),
			queue: (await c.queue())
				.filter((l) => l.startsWith('Camera'))
				.map((l) => l.split(' is open')[0]),
			days: (await loadOpenRoles(c.db, EVE)).find((r) => r.key === 'cam')!.sundays
		});
		// 5:00 pm, 75 minutes of service and 30 to pack down: over at 6:45.
		c.clock('2026-12-24 18:44');
		const before = await camera();
		expect(before.all).toEqual([EVE, LATE]);
		expect(before.home).toEqual([EVE, LATE]);
		expect(before.queue).toEqual([`Camera, ${FIVE}`, `Camera, ${ELEVEN}`]);
		c.clock('2026-12-24 18:45');
		const after = await camera();
		expect(after.all).toEqual([LATE]);
		expect(after.home).toEqual([LATE]);
		expect(after.queue).toEqual([`Camera, ${ELEVEN}`]);
		// The late one is still open that day.
		expect(after.days).toBe(before.days);

		// Nor can the person who handed it back have it again.
		const { backAfterAll } = await import('./back-after-all');
		c.db.raw
			.prepare(
				`INSERT INTO declines (person, service_id, slot, at) VALUES ('Casey', ?, 'tradCamera', ?)`
			)
			.run(EVE, '2026-12-20T15:00:00.000Z');
		expect(
			await backAfterAll({ db: c.db, sheet: c.env as never } as never, 'Casey', EVE, EVE)
		).toEqual({ ok: false, message: 'That service has already happened.' });

		// Nor can it be taken or asked about from a page left open; the late one still can.
		const deps = { db: c.db, sheet: c.env as never, refresh: c.pull } as never;
		expect(await takeSlot(deps, 'Casey', { serviceId: EVE, slot: 'tradCamera' }, EVE)).toEqual({
			ok: false,
			message: 'That job is not one you can take any more.'
		});
		expect(
			await askToCover(
				c.db,
				AV_LEAD,
				{ serviceId: EVE, slot: 'tradCamera', asked: 'Casey', candidates: ['Casey'] },
				EVE
			)
		).toMatchObject({ ok: false, message: 'That service is no longer ahead.' });
		expect(
			await takeSlot(deps, 'Casey', { serviceId: LATE, slot: 'tradCamera' }, EVE)
		).toMatchObject({
			ok: true
		});
	},
	LONG
);

it(
	"their own I can't make it is no news to them, a leader's change is",
	async () => {
		const c = await christmasEve('2026-12-19 10:00');
		await c.at('2026-12-19 11:00');
		const changed = (mail: readonly Mail[]) => mail.filter((m) => m.subject.includes('changed'));
		const news = async (p: string) =>
			(await c.bell(p)).filter((i) => i.kind === 'sunday').map((i) => i.title);

		// Only their own press: no email and no line, and the leaders hear as before.
		const from = c.mail.length;
		expect(await c.cant('Riley', EVE)).toMatchObject({ ok: true });
		expect(subjects(c.mail.slice(from)).map((s) => s.split(':')[0])).toEqual(['pat']);
		expect(changed(await c.at('2026-12-19 12:00'))).toEqual([]);
		expect((await news('Riley')).join()).not.toMatch(/off the schedule|away/);

		// Their own press on one service, a leader's change on the other: only the leader's is told.
		expect(await c.cant('Sam', EVE)).toMatchObject({ ok: true });
		await put(c, LATE, { tradPro: 'Sam' });
		const both = changed(await c.at('2026-12-19 13:00'));
		expect(subjects(both)).toEqual(['sam: Your Thursday, December 24 changed']);
		expect(both[0].text).toContain(`changed: now Sound, ${ELEVEN} and ProPresenter, ${ELEVEN}`);
		expect(both[0].text).not.toMatch(/off the schedule|5:00 pm/);

		// A leader who puts them back and takes them off again, soon after: both are told.
		expect(await c.cant('Jordan', LATE)).toMatchObject({ ok: true });
		c.clock('2026-12-19 13:02');
		await drop(c, { action: 'setAway', id: LATE, person: 'Jordan', away: false });
		await put(c, LATE, { tradStream: 'Jordan' });
		expect(subjects(changed(await c.at('2026-12-19 13:20')))).toEqual([
			'jordan: Your Thursday, December 24 changed'
		]);
		await put(c, LATE, { tradStream: '' });
		const off = changed(await c.at('2026-12-19 13:45'));
		expect(subjects(off)).toEqual(['jordan: Your Thursday, December 24 changed']);
		expect(off[0].text).toContain('you are off the schedule');
	},
	LONG
);

it(
	'two jobs, a team added in the hub, and someone on no rota',
	async () => {
		const c = await christmasEve('2026-12-18 10:00');
		// Quinn is on no AV or Creative rota: the added team's Door is all they have. Alex leads that team.
		const door = await c.addTeam('Welcome', 'Door', ['Quinn', 'Sam'], 'Alex');
		await door(EVE, 'Quinn');
		await door(LATE, 'Sam');
		const told = await c.at('2026-12-18 11:00');
		expect(to(told, 'Quinn').map((m) => m.subject)).toEqual(['You are on Thursday, December 24']);
		expect(to(told, 'Quinn')[0].text).toContain('- Door, Christmas Eve, 5:00 pm, Main Sanctuary');
		expect(await c.phone('Quinn')).toEqual([
			`Will you be there Thu, Dec 24? | You're on Door, ${FIVE}. Tap to let the team know.`
		]);
		expect((await c.page('Quinn', EVE)).yours!.rota.flatMap((r) => r.jobs)).toMatchObject([
			{ job: 'Door', service: FIVE, room: 'Main Sanctuary' }
		]);
		expect((await c.feed('Quinn')).match(/SUMMARY:.*/g)).toEqual([
			expect.stringContaining('Door\\, Christmas Eve\\, 5:00 pm')
		]);
		// Sam has the two AV jobs, the late one, and the Door there: four, each said once.
		const sam = (await c.page('Sam', EVE)).yours!.rota.flatMap((r) => r.jobs);
		expect(sam.map((j) => `${j.job}, ${j.service}`)).toEqual([
			`Sound, ${FIVE}`,
			`ProPresenter, ${FIVE}`,
			`Sound, ${ELEVEN}`,
			`Door, ${ELEVEN}`
		]);

		expect(to(await c.at('2026-12-22 10:00'), 'Quinn').map((m) => m.subject)).toEqual([
			'Reminder for Thursday, December 24'
		]);
		// A Door dropout reaches the Door's leader and no AV or Creative one.
		c.clock('2026-12-23 19:00');
		const { cantPart, partId } = await import('./team-part');
		const deps = { db: c.db, sheet: c.env, refresh: c.pull } as never;
		expect(await cantPart(deps, 'Quinn', partId(EVE), c.today())).toMatchObject({ ok: true });
		expect((await c.bell('Alex')).filter((i) => i.kind === 'cant')).toMatchObject([
			{ title: "Quinn can't make Thu, Dec 24", detail: `Still open: Door, ${FIVE}.` }
		]);
		for (const p of [AV_LEAD, CREATIVE_LEAD])
			expect((await c.bell(p)).filter((i) => i.kind === 'cant')).toEqual([]);
		await readsRight(c, ['Quinn', 'Sam', 'Alex', AV_LEAD], EVE);
	},
	LONG
);

it(
	'one job on both sets of a special’s seats is one job on the page',
	async () => {
		const c = await church('2026-12-18 10:00');
		const by = AV_LEAD;
		await c.act({
			action: 'addSpecialService',
			by,
			date: EVE,
			name: 'Christmas Eve',
			times: '5:00 pm'
		});
		await put(c, EVE, { tradSound: 'Sam', contSound: 'Sam' });
		const page = await c.page('Sam', EVE);
		expect(page.header.you.map((y) => y.job)).toEqual(['Sound']);
		expect(page.yours!.rota[0].jobs.map((j) => j.job)).toEqual(['Sound']);
		expect(page.people!.services[0].room).toBe('Main Sanctuary');
	},
	LONG
);

it(
	"put back on after I can't make it, while still away, they are told the job",
	async () => {
		const c = await christmasEve('2026-12-19 10:00');
		await c.at('2026-12-19 11:00');
		expect(await c.cant('Jordan', LATE)).toMatchObject({ ok: true });
		c.clock('2026-12-19 11:02');
		// The leader puts them back and the day stays marked away.
		await put(c, LATE, { tradStream: 'Jordan' });
		const from = c.mail.length;
		await c.at('2026-12-19 11:30');
		const mail = c.mail.slice(from).filter((m) => m.subject.includes('changed'));
		expect(subjects(mail)).toEqual(['jordan: Your Thursday, December 24 changed']);
		const line = `Thu, Dec 24: you are now on Stream, ${ELEVEN}`;
		expect(mail[0].text).toContain(`${line}. New on your schedule.`);
		expect(mail[0].text).not.toMatch(/marked away|Was away/);
		const bell = (await c.bell('Jordan')).filter((i) => i.kind === 'sunday');
		expect(bell.map((i) => i.title)).toEqual([line]);
		const phone = (await c.phone('Jordan')).join('\n');
		expect(phone).toContain(line);
		expect(phone).not.toContain('marked away');
		// Nobody else's news names them or their day away.
		const others = c.mail.slice(from).filter((m) => m.to !== 'jordan@example.com');
		expect(others.map((m) => m.text).join('\n')).not.toMatch(/Jordan|marked away/);
	},
	LONG
);
