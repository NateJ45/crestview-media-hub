// Photo and Video on the Schedule (docs/sheet-contract.md, contract 1.7): two optional,
// whole-Sunday slots. A snapshot without them must still parse and look exactly as before.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { SLOT_KEYS, SERVICE_SLOT_KEYS, type Snapshot, type Training } from '#lib/rota-types.js';
import { isSheetTrainingJob, sheetTrainingJobs, SLOT_INFO } from '#lib/admin-info.js';
import { calendarEvents, jobWords, jobsOf } from '#lib/team.js';
import { checkContract } from './sheet';
import {
	currentCopy,
	getMeta,
	listPeople,
	listTraining,
	openSlots,
	servicesInRange,
	sundaysFor,
	upsertSnapshot
} from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { toCard } from './team-sundays';
import { coverFor } from './requests';
import { parseEdit } from './admin-actions';
import { slotStates } from './confirmations';
import { staffSlots, staffWeeks } from './staff-data';
import { weekStats } from './admin-data';

const withCreative = () => structuredClone(fixture) as Snapshot;
/** The snapshot an older Sheet sends: no Photo or Video anywhere, no creativeSlots or trainingJobs. */
function without(): Snapshot {
	const s = structuredClone(fixture) as Snapshot;
	delete s.creativeSlots;
	delete s.trainingJobs;
	for (const row of [...s.services, ...s.draft]) {
		delete row.slots.photo;
		delete row.slots.video;
	}
	for (const t of s.training) {
		delete t.photo;
		delete t.video;
	}
	delete s.choices.slots.photo;
	delete s.choices.slots.video;
	return s;
}
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return f;
};

describe('slot keys', () => {
	it('the six service jobs come first, then Photo and Video', () => {
		expect([...SERVICE_SLOT_KEYS]).toHaveLength(6);
		expect([...SLOT_KEYS].slice(6)).toEqual(['photo', 'video']);
		expect(SLOT_INFO.photo).toMatchObject({ job: 'Photo', service: 'Both services' });
		expect(SLOT_INFO.video).toMatchObject({ job: 'Video', service: 'Both services' });
	});
});

describe('parsing the snapshot', () => {
	it('an older snapshot without the new fields parses and has none of them', () => {
		const old = checkContract(without());
		expect(old.creativeSlots).toBeUndefined();
		expect(old.trainingJobs).toBeUndefined();
		expect(old.services[0].slots).not.toHaveProperty('photo');
	});

	it('a snapshot with them keeps them, in order, and drops anything unknown', () => {
		const snap = checkContract({
			...withCreative(),
			creativeSlots: ['video', 'photo', 'drums'],
			trainingJobs: ['camera', 'photo', 'bogus']
		});
		expect(snap.creativeSlots).toEqual(['photo', 'video']);
		expect(snap.trainingJobs).toEqual(['camera', 'photo']);
	});

	it('junk in those fields switches nothing on', () => {
		const snap = checkContract({ ...withCreative(), creativeSlots: 'photo', trainingJobs: 7 });
		expect(snap.creativeSlots).toBeUndefined();
		expect(snap.trainingJobs).toBeUndefined();
	});
});

describe('the D1 mirror', () => {
	it('without the columns: no photo or video anywhere, same open jobs as before', async () => {
		const db = memoryD1();
		await upsertSnapshot(db, without());
		const copy = await currentCopy(db);
		expect(copy.services.every((s) => !('photo' in s.slots) && !('video' in s.slots))).toBe(true);
		expect((await listTraining(db)).every((t) => !('photo' in t))).toBe(true);
		const meta = await getMeta(db);
		expect(meta?.creativeSlots).toEqual([]);
		expect(meta?.trainingJobs).toEqual([]);
		const open = await openSlots(db, '2026-11-22', 8);
		expect(open.some((o) => o.slot === 'photo' || o.slot === 'video')).toBe(false);
		// The fixture row for Casey and the one for Taylor lose nothing else.
		const mine = await sundaysFor(db, 'Casey', '2026-11-22');
		expect(mine.every((m) => m.jobs.every((j) => j !== 'photo'))).toBe(true);
	});

	it('with the columns: they round-trip, blank stays blank, and the meta lists them', async () => {
		const db = memoryD1();
		await upsertSnapshot(db, withCreative());
		const copy = await currentCopy(db);
		const by = new Map(copy.services.map((s) => [s.id, s]));
		expect(by.get('2026-11-22')!.slots).toMatchObject({ photo: 'Casey', video: 'Taylor' });
		expect(by.get('2026-12-06')!.slots).toMatchObject({ photo: '', video: 'Taylor' });
		const meta = await getMeta(db);
		expect(meta?.creativeSlots).toEqual(['photo', 'video']);
		expect(meta?.trainingJobs).toEqual(['photo', 'video']);
		const training = await listTraining(db);
		expect(training.find((t) => t.name === 'Casey Example')).toMatchObject({
			photo: 'Trained',
			video: 'Training'
		});
		// A Photo person has the Sunday on My Sundays, and an empty Photo is never an open job.
		const mine = await sundaysFor(db, 'Casey', '2026-11-22');
		expect(mine[0].jobs).toEqual(['photo']);
		const open = await openSlots(db, '2026-11-22', 8);
		expect(open.some((o) => o.slot === 'photo' || o.slot === 'video')).toBe(false);
	});

	it('a Sheet that has no columns after one that had them goes back to none', async () => {
		const db = memoryD1();
		await upsertSnapshot(db, withCreative());
		await upsertSnapshot(db, without());
		expect((await getMeta(db))?.creativeSlots).toEqual([]);
		const copy = await currentCopy(db);
		expect(copy.services.every((s) => !('photo' in s.slots))).toBe(true);
	});
});

describe('Training jobs on the Sheet', () => {
	it('Photo and Video join the four only when the snapshot lists them', () => {
		expect(sheetTrainingJobs()).toEqual(['camera', 'sound', 'pro', 'stream']);
		expect(sheetTrainingJobs([])).toEqual(['camera', 'sound', 'pro', 'stream']);
		expect(sheetTrainingJobs(['video'])).toEqual(['camera', 'sound', 'pro', 'stream', 'video']);
		expect(isSheetTrainingJob('photo')).toBe(false);
		expect(isSheetTrainingJob('photo', [])).toBe(false);
		expect(isSheetTrainingJob('photo', ['photo'])).toBe(true);
		expect(isSheetTrainingJob('video', ['photo'])).toBe(false);
		expect(isSheetTrainingJob('sound')).toBe(true);
	});

	it('setTraining for Photo is refused until the Sheet has the column', () => {
		const f = form({ name: 'Casey Example', job: 'photo', value: 'Trained', expected: 'Training' });
		expect(parseEdit('training', f, 'Jordan')).toMatchObject({
			error: 'That training cell is not one the Sheet has.'
		});
		expect(parseEdit('training', f, 'Jordan', [])).toHaveProperty('error');
		const ok = parseEdit('training', f, 'Jordan', ['photo']);
		expect(ok).toMatchObject({
			action: { action: 'setTraining', job: 'photo', name: 'Casey Example', value: 'Trained' }
		});
	});

	it('the four old jobs still work with no list', () => {
		const f = form({ name: 'Sam Example', job: 'sound', value: 'Trained', expected: '' });
		expect(parseEdit('training', f, 'Jordan')).toMatchObject({
			action: { action: 'setTraining', job: 'sound' }
		});
	});
});

describe('setSlot for the new slots', () => {
	it('is built like any other slot (the Sheet refuses it if it has no such column)', () => {
		const f = form({ id: '2026-11-22', slot: 'photo', value: 'Sam', expected: '' });
		expect(parseEdit('slot', f, 'Jordan')).toMatchObject({
			action: { action: 'setSlot', slot: 'photo', id: '2026-11-22', value: 'Sam' }
		});
	});
});

describe('the Sunday ticket and the calendar', () => {
	const setup = fixture.setup as Snapshot['setup'];
	const row = (id: string) => fixture.services.find((s) => s.id === id) as Snapshot['services'][0];

	it('a Photo person gets one job covering both services, arriving for the earlier one', () => {
		const card = toCard(row('2026-11-22'), 'Casey', setup, [], '2026-11-20');
		expect(card.jobs).toHaveLength(1);
		expect(card.jobs[0]).toMatchObject({
			slot: 'photo',
			role: 'Photo',
			service: 'Both services',
			tone: 'photo',
			time: '9:30',
			also: '11:00',
			arrive: '9:00'
		});
	});

	it('after the swap date the earlier service is the other one', () => {
		const card = toCard(row('2026-11-29'), 'Casey', setup, [], '2026-11-20');
		expect(card.jobs[0]).toMatchObject({ time: '9:00', also: '11:00', arrive: '8:30' });
	});

	it('a special service has no Setup time, so no times and no "also"', () => {
		const special = {
			...row('2026-11-22'),
			special: true,
			id: 'x',
			slots: { ...row('2026-11-22').slots }
		};
		const card = toCard(special, 'Casey', setup, [], '2026-11-20');
		expect(card.jobs[0]).toMatchObject({ time: null, also: null, arrive: null });
	});

	it('someone with a service job and Photo sees both, service job first', () => {
		const r = { ...row('2026-11-22'), slots: { ...row('2026-11-22').slots, photo: 'Morgan' } };
		expect(jobsOf(r, 'Morgan').map((j) => j.slot)).toEqual(['tradStream', 'photo']);
		expect(jobWords(jobsOf(r, 'Morgan'))).toBe('Stream, Traditional and Photo, both services');
	});

	it('the calendar event runs from arrival to 75 minutes after the later service starts', () => {
		const card = toCard(row('2026-11-22'), 'Casey', setup, [], '2026-11-20');
		const [ev] = calendarEvents(card);
		expect(ev).toContain('DTSTART;TZID=America/New_York:20261122T090000');
		expect(ev).toContain('DTEND;TZID=America/New_York:20261122T121500');
		expect(ev).toContain('SUMMARY:Crestview Media: Photo\\, both services');
		expect(ev).toContain('LOCATION:Both sanctuaries\\, Crestview Presbyterian Church');
	});

	it('a service job still ends 75 minutes after its own start', () => {
		const card = toCard(row('2026-11-22'), 'Pat', setup, [], '2026-11-20');
		const [ev] = calendarEvents(card);
		expect(ev).toContain('DTEND;TZID=America/New_York:20261122T104500');
	});
});

describe('counts and gaps never include Photo or Video', () => {
	it('weekStats counts the six service jobs only', () => {
		const s = withCreative().services;
		const stats = weekStats(s);
		const sixOnly = weekStats(
			s.map((r) => ({ ...r, slots: { ...r.slots, photo: undefined, video: undefined } }))
		);
		expect(stats).toEqual(sixOnly);
	});

	it('the church overview lists the six service jobs, and open jobs exclude Photo and Video', () => {
		const rows = withCreative().services;
		expect(
			staffWeeks(rows).every((w) => w.openJobs.every((j) => j.job !== 'Photo' && j.job !== 'Video'))
		).toBe(true);
		expect(staffSlots(rows[0], slotStates(rows[0], [], []))).toHaveLength(5);
	});

	it('an empty Photo or Video is not an open job or a "cant"', () => {
		const rows = withCreative().services;
		const states = slotStates(rows[1], [], []);
		expect(states.photo).toMatchObject({ status: 'not-yet', who: 'Casey' });
		expect(states.video).toBeUndefined();
	});
});

describe('cover for Photo', () => {
	it('a Photo person who cannot make it gets a cover list of people trained on Photo', async () => {
		const db = memoryD1();
		const snap = withCreative();
		snap.training.find((t) => t.name === 'Jamie Example')!.photo = 'Trained';
		// Photo cover comes from the Creative rota (Roster S) only (step 2 of the split plan).
		snap.people.find((p) => p.rota === 'Jamie')!.creativeRota = true;
		await upsertSnapshot(db, snap);
		const [services, people, training] = await Promise.all([
			servicesInRange(db, '2026-11-22', '2027-01-30'),
			listPeople(db),
			listTraining(db)
		]);
		const cover = coverFor(services, people, training as Training[], '2026-11-29', 'Casey');
		expect(Object.keys(cover)).toEqual(['photo']);
		expect(cover.photo!.map((c) => c.name)).toEqual(['Jamie']);
	});

	it('a service job is unchanged: Casey has no service job on the 29th, so no cover list', async () => {
		const db = memoryD1();
		await upsertSnapshot(db, withCreative());
		const [services, people, training] = await Promise.all([
			servicesInRange(db, '2026-11-22', '2027-01-30'),
			listPeople(db),
			listTraining(db)
		]);
		const cover = coverFor(services, people, training, '2026-12-13', 'Casey');
		expect(Object.keys(cover)).toEqual(['contPro']);
	});
});
