import { beforeEach, describe, expect, it } from 'vitest';
import { churchTimeToUtc, serviceMinutes } from '#lib/service-status.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listFaults } from './faults';
import { loadPublicSunday } from './public-sunday';
import { seedRota } from './rota-seed.testutil';
import { reportStreamProblem, SAME_MINUTES, VIEWER } from './stream-problem';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await seedRota(db);
});

/** Ten minutes into the first service of a Sunday from the placeholder rota. */
async function onAir() {
	const day = await loadPublicSunday(db, '2026-11-01');
	const first = [...day.services].sort(
		(a, b) => serviceMinutes(a.time) - serviceMinutes(b.time)
	)[0];
	const mins = serviceMinutes(first.time) + 10;
	const at = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
	return churchTimeToUtc(day.isoDate, at)!;
}

const faults = () => listFaults(db);

describe('"Stream not working?"', () => {
	it('puts one stopping line on the fault list, naming nobody', async () => {
		const now = await onAir();
		expect(await reportStreamProblem(db, { choice: 'sound', sender: 'a', now })).toBe('sent');
		const list = await faults();
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({
			person: VIEWER,
			what: 'From the Watch page: no sound.',
			stopping: true,
			state: 'new'
		});
	});

	it('adds nothing while the same complaint is fresh, then does', async () => {
		const now = await onAir();
		await reportStreamProblem(db, { choice: 'sound', sender: 'a', now });
		expect(await reportStreamProblem(db, { choice: 'sound', sender: 'b', now })).toBe('sent');
		expect(await faults()).toHaveLength(1);
		const later = new Date(now.getTime() + (SAME_MINUTES + 1) * 60_000);
		await reportStreamProblem(db, { choice: 'sound', sender: 'b', now: later });
		expect(await faults()).toHaveLength(2);
	});

	it('limits one address', async () => {
		const now = await onAir();
		for (let i = 0; i < 6; i++) {
			await reportStreamProblem(db, { choice: 'picture', sender: 'a', now });
		}
		expect(await reportStreamProblem(db, { choice: 'stops', sender: 'a', now })).toBe('limited');
		expect(await faults()).toHaveLength(1);
	});

	it('takes only the three answers, and only while a service is on', async () => {
		const now = await onAir();
		expect(await reportStreamProblem(db, { choice: 'my own words', sender: 'a', now })).toBe(
			'invalid'
		);
		const midweek = new Date(now.getTime() + 2 * 86_400_000);
		expect(await reportStreamProblem(db, { choice: 'sound', sender: 'a', now: midweek })).toBe(
			'closed'
		);
		expect(await faults()).toHaveLength(0);
	});
});
