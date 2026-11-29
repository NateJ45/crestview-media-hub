// The newcomer path over the real migrations (node:sqlite): who looks new, the welcome, the
// planned first Sunday and its buddy, "How was it?", the board checklist, New people and the
// calendar. Placeholder people only.
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PACKS, PACK_PARTS, jobFromEnquiry, partsOf, teamsFor } from '#lib/first-sunday.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { buildFeed } from './calendar-feed';
import { publish, saveDraft } from './documents';
import { livePack, packDoc } from './first-sunday';
import {
	answerHow,
	cancelPlan,
	dismissWelcome,
	enquiryTodos,
	livePlans,
	newPeople,
	newcomerFor,
	planDays,
	planFor,
	setPlan,
	showingFor
} from './newcomer';

const TODAY = '2026-11-25';
const NOW = new Date('2026-11-25T15:00:00Z');
const NEXT = '2026-11-29';

let db: ReturnType<typeof memoryD1>;

const person = (rota: string, email: string, status = 'On rota') =>
	db.raw
		.prepare(`INSERT INTO people (rota, full, status, email, sort) VALUES (?, ?, ?, ?, 0)`)
		.run(rota, `${rota} Example`, status, email);
const service = (id: string, date: string, sound = '', learning = '') =>
	db.raw
		.prepare(`INSERT INTO services (id, date, trad_sound, learning, sort) VALUES (?, ?, ?, ?, 0)`)
		.run(id, date, sound, learning);
const enquiry = (name: string, contact: string, job: string, stage: string) =>
	db.raw
		.prepare(
			`INSERT INTO enquiries (created_at, name, contact, job, ip_hash, stage) VALUES (?, ?, ?, ?, 'x', ?)`
		)
		.run('2026-11-10T10:00:00Z', name, contact, job, stage);

beforeEach(() => {
	db = memoryD1();
	person('Pat', 'pat@example.com');
	person('Sam', 'sam@example.com');
	person('Jordan', 'jordan@example.com');
	service('s-old', '2026-11-15', 'Sam');
	service('s-next', NEXT, 'Sam');
});

const plan = (over: Partial<{ person: string; date: string; job: string; buddy: string }> = {}) =>
	setPlan(
		db,
		{ person: 'Pat', date: NEXT, job: 'sound', buddy: 'Sam', ...over },
		'Jordan',
		TODAY,
		NOW
	);

describe('the First Sunday pack', () => {
	it('is never blank: the starting wording until one is published', async () => {
		const first = await livePack(db, 'av');
		expect(first.published).toBe(false);
		for (const p of PACK_PARTS) expect(first.parts[p.id].length).toBeGreaterThan(10);
		const doc = await packDoc(db, 'av', 'Jordan');
		const meta = { parts: { ...DEFAULT_PACKS.av.parts, parking: 'Use the side door.' } };
		await saveDraft(db, doc.id, { title: doc.title, meta }, 'Jordan');
		// Saving changes nothing for readers.
		expect((await livePack(db, 'av')).parts.parking).toBe(DEFAULT_PACKS.av.parts.parking);
		await publish(db, doc.id, 'Jordan');
		expect((await livePack(db, 'av')).parts.parking).toBe('Use the side door.');
	});
	it('falls back part by part, and follows the job', () => {
		expect(partsOf({ parts: { wear: '  ' } }, 'av').wear).toBe(DEFAULT_PACKS.av.parts.wear);
		expect(teamsFor(['photo', 'sound'])).toEqual(['creative', 'av']);
		expect(teamsFor([])).toEqual(['av']);
		expect(jobFromEnquiry('pp')).toBe('pro');
		expect(jobFromEnquiry('any')).toBeNull();
	});
});

describe('who is new', () => {
	it('welcomes someone who has never served, with the job they asked about', async () => {
		enquiry('Pat Example', 'PAT@example.com', 'cam', 'joined');
		const v = await newcomerFor(db, 'Pat', TODAY, NOW);
		expect(v.welcome?.jobs.map((j) => j.job)).toEqual(['camera']);
		expect(v.welcome?.jobs[0].steps).toHaveLength(3);
		expect(v.howAsk).toBeNull();
	});
	it('does not welcome someone who has served, or is already Trained', async () => {
		expect((await newcomerFor(db, 'Sam', TODAY, NOW)).welcome).toBeNull();
		db.raw
			.prepare(
				`INSERT INTO training (name, camera, sound, pro, stream, note, sort) VALUES ('Jordan', 'Trained', '', '', '', '', 0)`
			)
			.run();
		expect((await newcomerFor(db, 'Jordan', TODAY, NOW)).welcome).toBeNull();
	});
	it('keeps the welcome once seen, even after a first step is ticked', async () => {
		await newcomerFor(db, 'Pat', TODAY, NOW);
		db.raw
			.prepare(
				`INSERT INTO training_progress (id, person, job, step_id, kind, note, done_at, done_by) VALUES ('t1', 'Pat', 'sound', 'x', 'guide', '', ?, 'Pat')`
			)
			.run(NOW.toISOString());
		expect((await newcomerFor(db, 'Pat', TODAY, NOW)).welcome).not.toBeNull();
	});
	it('steps aside after "Hide this", and after they have served', async () => {
		await newcomerFor(db, 'Pat', TODAY, NOW);
		await dismissWelcome(db, 'Pat', NOW);
		expect((await newcomerFor(db, 'Pat', TODAY, NOW)).welcome).toBeNull();
		await newcomerFor(db, 'Jordan', TODAY, NOW);
		service('s-served', '2026-11-22', 'Jordan');
		expect((await newcomerFor(db, 'Jordan', TODAY, NOW)).welcome).toBeNull();
	});
});

describe('a planned first Sunday', () => {
	it('shows the newcomer their buddy, and the buddy who they are showing', async () => {
		expect((await plan()).ok).toBe(true);
		const pat = await newcomerFor(db, 'Pat', TODAY, NOW);
		expect(pat.plan).toMatchObject({ date: NEXT, buddy: 'Sam', jobLabel: 'Sound' });
		const sam = await newcomerFor(db, 'Sam', TODAY, NOW);
		expect(sam.showing).toEqual([{ date: NEXT, person: 'Pat', jobLabel: 'Sound', tone: 'sound' }]);
		expect(await showingFor(db, 'Jordan', TODAY)).toEqual([]);
	});
	it('refuses a stranger, themselves, a paused buddy and a day gone by', async () => {
		person('Drew', 'drew@example.com', 'Paused');
		for (const bad of [
			{ person: 'Nobody' },
			{ buddy: 'Pat' },
			{ buddy: 'Drew' },
			{ buddy: 'Nobody' },
			{ date: '2026-11-01' },
			{ job: 'drums' }
		])
			expect((await plan(bad)).ok, JSON.stringify(bad)).toBe(false);
		expect(await livePlans(db)).toEqual([]);
	});
	it('keeps one live plan, ending the old row, and takes one off without deleting it', async () => {
		await plan();
		await plan({ buddy: 'Jordan' });
		expect((await livePlans(db)).map((p) => p.buddy)).toEqual(['Jordan']);
		expect((await cancelPlan(db, 'Pat', 'Jordan', NOW)).ok).toBe(true);
		expect(await planFor(db, 'Pat')).toBeNull();
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM shadow_plans`).get()).toEqual({ n: 2 });
	});
	it('asks "How was it?" only after the day, once, from the newcomer', async () => {
		await plan();
		const answer = (who: string, today: string) =>
			answerHow(db, who, { feel: '4', note: 'Friendly.' }, today, NOW);
		expect((await answer('Pat', NEXT)).ok).toBe(false);
		const after = '2026-11-30';
		expect((await newcomerFor(db, 'Pat', after, NOW)).howAsk).toBe(NEXT);
		expect((await answer('Sam', after)).ok).toBe(false);
		expect((await answerHow(db, 'Pat', { feel: '9', note: '' }, after, NOW)).ok).toBe(false);
		expect((await answer('Pat', after)).ok).toBe(true);
		expect((await answer('Pat', after)).ok).toBe(false);
		expect(await planFor(db, 'Pat')).toMatchObject({ feel: 4, howNote: 'Friendly.' });
		const v = await newcomerFor(db, 'Pat', after, NOW);
		expect([v.howAsk, v.plan, v.welcome]).toEqual([null, null, null]);
	});
	it('offers the Sheet days, else Sundays', async () => {
		expect(await planDays(db, TODAY)).toEqual([NEXT]);
		expect((await planDays(db, '2027-06-02'))[0]).toBe('2027-06-06');
	});
	it('goes into both calendar feeds by first name only', async () => {
		await plan();
		const pat = (await buildFeed(db, 'Pat', TODAY, NOW))!.replace(/\r\n /g, '');
		expect(pat).toContain('your first Sunday (Sound)\\, with Sam');
		expect(pat).toContain('DTSTART;VALUE=DATE:20261129');
		const sam = (await buildFeed(db, 'Sam', TODAY, NOW))!.replace(/\r\n /g, '');
		expect(sam).toContain('showing Pat the ropes (Sound)');
		expect(sam).not.toContain('Example');
	});
});

describe('the board checklist', () => {
	const people = async () => (await import('./db')).listPeople(db);

	it('ticks itself from what the hub can see', async () => {
		const rows = [
			{ id: 1, name: 'Pat', contact: 'pat@example.com' },
			{ id: 2, name: 'Robin Example', contact: '555 010 0199' },
			{ id: 3, name: 'Alex', contact: 'alex@example.com' }
		];
		person('Robin', '', 'Starting');
		let t = enquiryTodos(rows, await people(), await livePlans(db));
		expect(t.get(1)).toEqual({
			rota: 'Pat',
			byName: false,
			roster: true,
			date: false,
			buddy: false
		});
		// A phone enquiry matches by whole name, flagged; not On rota yet.
		expect(t.get(2)).toMatchObject({ rota: 'Robin', byName: true, roster: false });
		expect(t.get(3)).toMatchObject({ rota: null, roster: false });
		await plan({ buddy: '' });
		t = enquiryTodos(rows, await people(), await livePlans(db));
		expect(t.get(1)).toMatchObject({ date: true, buddy: false });
		await plan();
		t = enquiryTodos(rows, await people(), await livePlans(db));
		expect(t.get(1)).toMatchObject({ date: true, buddy: true });
	});
});

describe('New people', () => {
	it('lists the first eight weeks with what each needs', async () => {
		let list = await newPeople(db, TODAY);
		// Sam has served and has no record: not new.
		expect(list.map((p) => [p.rota, p.stage])).toEqual([
			['Jordan', 'no-date'],
			['Pat', 'no-date']
		]);
		await plan({ buddy: '' });
		list = await newPeople(db, TODAY);
		expect(list.find((p) => p.rota === 'Pat')?.stage).toBe('no-buddy');
		// Nine weeks on, a planned day has aged out.
		expect((await newPeople(db, '2027-02-10')).map((p) => p.rota)).toEqual(['Jordan']);
	});
});
