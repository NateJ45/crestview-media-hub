// "Learn a job on a Sunday": ask, take back, approve (the learner seat) and not this time, over the
// real migrations (node:sqlite) and the fixture rota (placeholder names).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { adminQueue, queueInputFrom } from '#lib/admin-queue.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { refreshMirror } from './sync';
import {
	approveLearn,
	askToLearn,
	declineLearn,
	learnForAdmin,
	learnOptions,
	learnTeam,
	withdrawLearn
} from './learn-requests';
import type { Deps } from './team-actions';

const TODAY = '2026-11-21';
const DAY = '2026-11-29';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

const deps = (): Deps => ({
	db,
	sheet: { DB: db },
	refresh: async () => {
		await refreshMirror({ DB: db }, { force: true, who: 'test' });
	}
});
const learner = () =>
	(
		db.raw.prepare(`SELECT learning AS v FROM av_sundays WHERE service_id = ?`).get(DAY) as {
			v: string;
		}
	).v;
const status = (id: string) =>
	(db.raw.prepare(`SELECT status FROM learn_requests WHERE id = ?`).get(id) as { status: string })
		.status;

async function ask(person: string, job: string) {
	const r = await askToLearn(db, person, { serviceId: DAY, job }, TODAY);
	if (!r.ok) throw new Error(r.message);
	return (
		db.raw
			.prepare(`SELECT id FROM learn_requests WHERE person = ? AND status = 'open'`)
			.get(person) as { id: string }
	).id;
}

describe('asking to learn a job', () => {
	it('offers only jobs not trained on and Sundays they are free with no learner', async () => {
		const o = (await learnOptions(db, 'Pat', TODAY))!;
		expect(o.jobs.map((j) => j.key)).not.toContain('camera');
		expect(o.jobs.map((j) => j.key)).toContain('sound');
		expect(o.sundays.map((s) => s.id)).toContain(DAY);
		db.raw.prepare(`UPDATE services SET learning = 'Sam' WHERE id = ?`).run(DAY);
		expect((await learnOptions(db, 'Pat', TODAY))!.sundays.map((s) => s.id)).not.toContain(DAY);
		expect(await learnOptions(db, 'Nobody', TODAY)).toBeNull();
	});

	it('stores one ask a date, and only the asker takes it back', async () => {
		const id = await ask('Pat', 'sound');
		expect((await askToLearn(db, 'Pat', { serviceId: DAY, job: 'pro' }, TODAY)).ok).toBe(false);
		expect((await withdrawLearn(db, 'Sam', id)).ok).toBe(false);
		expect((await withdrawLearn(db, 'Pat', id)).ok).toBe(true);
		expect(status(id)).toBe('withdrawn');
		expect((await withdrawLearn(db, 'Pat', id)).ok).toBe(false);
	});

	it('approving writes the learner seat; a second ask that day stays open', async () => {
		const id = await ask('Pat', 'sound');
		const rows = await learnForAdmin(db, TODAY);
		expect(rows).toMatchObject([{ id, person: 'Pat', job: 'sound', learner: '' }]);
		expect(await learnTeam(db, id)).toBe('av');
		const other = (await learnOptions(db, 'Riley', TODAY))!;
		const second = other.sundays.some((s) => s.id === DAY)
			? await ask('Riley', other.jobs[0].key)
			: null;

		expect((await approveLearn(deps(), 'Jordan', id, TODAY)).ok).toBe(true);
		expect(learner()).toBe('Pat');
		expect(status(id)).toBe('approved');
		expect((await approveLearn(deps(), 'Jordan', id, TODAY)).ok).toBe(false);

		expect(second).toBeTruthy();
		const r = await approveLearn(deps(), 'Jordan', second!, TODAY);
		expect(r).toMatchObject({ ok: false, message: expect.stringContaining('already learning') });
		expect(status(second!)).toBe('open');
		expect((await declineLearn(db, 'Jordan', second!)).ok).toBe(true);
		expect(status(second!)).toBe('declined');
		expect(learner()).toBe('Pat');
	});

	it('a Creative-only person can be approved', async () => {
		db.raw.prepare(`UPDATE av_people SET status = 'Off', until = '' WHERE rota = 'Pat'`).run();
		db.raw.prepare(`UPDATE people SET status = 'Off', creative_rota = 1 WHERE rota = 'Pat'`).run();
		const id = await ask('Pat', 'photo');
		expect(await learnTeam(db, id)).toBe('creative');
		const r = await approveLearn(deps(), 'Jordan', id, TODAY);
		expect(r).toMatchObject({ ok: true });
		expect(learner()).toBe('Pat');
	});

	it('the Needs you row goes to the desk of the job team', async () => {
		await ask('Pat', 'sound');
		const learn = await learnForAdmin(db, TODAY);
		const source = {
			confirmCard: { date: DAY, cant: [] },
			weeks: [],
			offers: [],
			signOffs: [],
			learn
		};
		const rows = (desk: 'av' | 'creative') =>
			adminQueue(queueInputFrom(source, { enquiries: 0, day: (d) => d, sync: 'ok', desk })).filter(
				(i) => i.key === 'learn'
			);
		expect(rows('av')).toMatchObject([
			{ decide: 'learn', title: 'Pat asked to learn Sound', when: 'sunday', waiting: true }
		]);
		expect(rows('creative')).toEqual([]);
	});
});
