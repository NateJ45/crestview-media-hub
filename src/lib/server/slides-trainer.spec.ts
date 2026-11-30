// The slides trainer's page guard and its drill's XP: the same capability as the desk trainer,
// and the Check yourself drill pays inside the one weekly practice cap.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { PRACTICE_XP } from '#lib/xp.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { recordRound } from './practice';

const NOW = new Date('2027-03-01T15:00:00Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);

describe('the slides page guard', () => {
	const locals = (role: string | null, roles: string[] = role ? [role] : []) =>
		({
			role,
			roles,
			rota: role ? 'Pat' : null,
			user: role ? { id: 'u', email: 'pat@example.com' } : null,
			shared: false
		}) as unknown as App.Locals;
	const thrown = async (fn: () => unknown) => {
		try {
			await fn();
		} catch (e) {
			return e;
		}
		return null;
	};
	const url = new URL('https://hub.example.org/my/learn/slides');

	it('lets the team in and keeps the worship-only readers and the signed out out', async () => {
		const { load } = await import('../../routes/(team)/my/learn/slides/+page.server');
		const run = (who: App.Locals) => load({ locals: who, url } as never);
		const out = await thrown(() => run(locals(null)));
		expect(isRedirect(out) && out.location).toBe('/sign-in?next=%2Fmy%2Flearn%2Fslides');
		const worship = await thrown(() => run(locals('guest', ['guest', 'worship'])));
		expect(isHttpError(worship) && worship.status).toBe(403);
		expect(await run(locals('volunteer'))).toEqual({});
	});
});

describe('Screens on cue XP', () => {
	let db: ReturnType<typeof memoryD1>;
	beforeEach(() => {
		db = memoryD1();
	});

	it('pays the first pass once and shares the weekly round cap with the other drills', async () => {
		let paid = 0;
		for (let i = 0; i < 3; i++) {
			const r = await recordRound(db, 'Sam', 'on-cue', 40, later(i * 10_000));
			if (r.ok) paid += r.xp;
		}
		expect(paid).toBe(PRACTICE_XP.roundsPerWeek * PRACTICE_XP.perRound);
		const first = await recordRound(db, 'Sam', 'screens-on-cue', 100, later(60_000));
		const again = await recordRound(db, 'Sam', 'screens-on-cue', 100, later(120_000));
		expect(first.ok && first.xp).toBe(PRACTICE_XP.firstPass);
		expect(again.ok && again.xp).toBe(0);
	});
});
