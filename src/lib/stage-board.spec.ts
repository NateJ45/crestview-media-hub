import { describe, expect, it } from 'vitest';
import {
	MOVE_FAILED,
	MOVE_REFUSED,
	groupByStage,
	runMove,
	targetsFor,
	withOverrides,
	type BoardCard,
	type Overrides,
	type Stage
} from './stage-board';

const stages: Stage[] = [
	{ id: 'a', label: 'First' },
	{ id: 'b', label: 'Second' },
	{ id: 'c', label: 'Third' }
];
const cards: BoardCard[] = [
	{ id: '1', stage: 'a' },
	{ id: '2', stage: 'b' },
	{ id: '3', stage: 'a' }
];
const anywhere = () => true;

function store(start: Overrides = {}) {
	let o = start;
	return { get: () => o, set: (n: Overrides) => (o = n), read: () => o };
}

describe('groupByStage and withOverrides', () => {
	it('groups in stage order and keeps the card order', () => {
		const g = groupByStage(stages, cards);
		expect(g.a.map((c) => c.id)).toEqual(['1', '3']);
		expect(g.b.map((c) => c.id)).toEqual(['2']);
		expect(g.c).toEqual([]);
	});

	it('drops a card whose stage is not on the board instead of throwing', () => {
		expect(groupByStage(stages, [{ id: 'x', stage: 'zzz' }]).a).toEqual([]);
	});

	it('shows a move in flight in its new column', () => {
		const shown = withOverrides(cards, { '1': 'c' });
		expect(groupByStage(stages, shown).c.map((c) => c.id)).toEqual(['1']);
		expect(cards[0].stage).toBe('a');
	});
});

describe('targetsFor', () => {
	it('lists every other stage the rule allows', () => {
		expect(targetsFor(cards[0], stages, anywhere).map((s) => s.id)).toEqual(['b', 'c']);
		const upOnly = (c: BoardCard, to: string) => to > c.stage;
		expect(targetsFor(cards[1], stages, upOnly).map((s) => s.id)).toEqual(['c']);
		expect(targetsFor({ id: '9', stage: 'c' }, stages, upOnly)).toEqual([]);
	});
});

describe('runMove', () => {
	it('moves at once and keeps the move when the save works', async () => {
		const s = store();
		let saw: Overrides = {};
		const r = await runMove({
			card: cards[0],
			to: 'b',
			canMove: anywhere,
			getOverrides: s.get,
			setOverrides: s.set,
			onmove: () => {
				saw = { ...s.read() };
			}
		});
		expect(r).toEqual({ ok: true });
		expect(saw).toEqual({ '1': 'b' });
		expect(s.read()).toEqual({ '1': 'b' });
	});

	it('rolls back only that card when the save fails, and says why', async () => {
		const s = store({ '2': 'c' });
		const r = await runMove({
			card: cards[0],
			to: 'b',
			canMove: anywhere,
			getOverrides: s.get,
			setOverrides: s.set,
			onmove: async () => {
				s.set({ ...s.read(), '3': 'b' }); // another card moved meanwhile
				throw new Error('The Sheet could not be reached.');
			}
		});
		expect(r).toEqual({ ok: false, message: 'The Sheet could not be reached.' });
		expect(s.read()).toEqual({ '2': 'c', '3': 'b' });
	});

	it('restores an earlier move in flight for the same card', async () => {
		const s = store({ '1': 'b' });
		const r = await runMove({
			card: { id: '1', stage: 'b' },
			to: 'c',
			canMove: anywhere,
			getOverrides: s.get,
			setOverrides: s.set,
			onmove: () => Promise.reject('nope')
		});
		expect(r).toEqual({ ok: false, message: MOVE_FAILED });
		expect(s.read()).toEqual({ '1': 'b' });
	});

	it('refuses a move the rule forbids, or to the same stage, and changes nothing', async () => {
		const s = store();
		let saved = 0;
		const deps = {
			getOverrides: s.get,
			setOverrides: s.set,
			onmove: () => {
				saved++;
			}
		};
		const no = await runMove({ card: cards[1], to: 'a', canMove: () => false, ...deps });
		expect(no).toEqual({ ok: false, message: MOVE_REFUSED });
		const same = await runMove({ card: cards[1], to: 'b', canMove: anywhere, ...deps });
		expect(same).toEqual({ ok: false, message: MOVE_REFUSED });
		expect(saved).toBe(0);
		expect(s.read()).toEqual({});
	});
});
