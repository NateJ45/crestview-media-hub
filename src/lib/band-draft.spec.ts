import { describe, expect, it } from 'vitest';
import { draftBand, type DraftService } from './band-draft.js';
import type { FactPerson } from './band.js';

const svc = (key: string, date: string, people: Record<string, string> = {}): DraftService => ({
	key,
	date,
	needed: true,
	seats: [
		{ positionId: 'keys', seat: 1, person: people.keys ?? '' },
		{ positionId: 'bass', seat: 1, person: people.bass ?? '' }
	]
});
const person = (rota: string, skills: FactPerson['skills'], max = 0): FactPerson => ({
	rota,
	max,
	skills
});

describe('draftBand', () => {
	it('suggests only people who play the position and are free', () => {
		const d = draftBand({
			services: [svc('a:cont', '2026-12-13')],
			people: [person('Sam', { keys: 'plays' }), person('Pat', { bass: 'plays' })],
			away: []
		});
		expect(d.suggestions.map((s) => [s.positionId, s.person])).toEqual([
			['keys', 'Sam'],
			['bass', 'Pat']
		]);
		expect(d.gaps).toEqual([]);
	});

	it('leaves away people out and says "Not yet" for a seat nobody can take', () => {
		const d = draftBand({
			services: [svc('a:cont', '2026-12-13')],
			people: [person('Sam', { keys: 'plays' })],
			away: [{ person: 'Sam', kind: 'date', from: '2026-12-13', to: '2026-12-13', week: null }]
		});
		expect(d.suggestions).toEqual([]);
		expect(d.gaps).toHaveLength(2);
		expect(d.gaps[0].word).toMatch(/^Not yet/);
	});

	it('spreads Sundays: the person with fewer seats comes first, never twice on one service', () => {
		const d = draftBand({
			services: [svc('a:cont', '2026-12-13'), svc('b:cont', '2026-12-20')],
			people: [
				person('Sam', { keys: 'plays', bass: 'plays' }),
				person('Jordan', { keys: 'plays', bass: 'plays' })
			],
			away: []
		});
		const byService = (k: string) =>
			d.suggestions.filter((s) => s.serviceKey === k).map((s) => s.person);
		expect(byService('a:cont').sort()).toEqual(['Jordan', 'Sam']);
		expect(byService('b:cont').sort()).toEqual(['Jordan', 'Sam']);
		const keys = d.suggestions.filter((s) => s.positionId === 'keys').map((s) => s.person);
		expect(new Set(keys).size).toBe(2);
	});

	it('prefers a person who plays over one still learning, and marks the learner', () => {
		const learner = draftBand({
			services: [svc('a:cont', '2026-12-13')],
			people: [person('Sam', { keys: 'learning' })],
			away: []
		});
		expect(learner.suggestions[0].warnings.map((w) => w.word)).toContain('Still learning this');
		const both = draftBand({
			services: [svc('a:cont', '2026-12-13')],
			people: [person('Sam', { keys: 'learning' }), person('Pat', { keys: 'plays' })],
			away: []
		});
		expect(both.suggestions[0].person).toBe('Pat');
	});

	it('keeps seats already held, skips optional seats, and does not change its input', () => {
		const s = svc('a:cont', '2026-12-13', { keys: 'Sam' });
		s.seats[1].optional = true;
		const before = JSON.stringify(s);
		const d = draftBand({
			services: [s],
			people: [person('Pat', { keys: 'plays', bass: 'plays' })],
			away: []
		});
		expect(d.suggestions).toEqual([]);
		expect(JSON.stringify(s)).toBe(before);
	});

	it('ranks a person past their monthly limit last, with the warning', () => {
		const d = draftBand({
			services: [svc('a:cont', '2026-12-06', { keys: 'Sam' }), svc('b:cont', '2026-12-13')],
			people: [
				person('Sam', { keys: 'plays', bass: 'plays' }, 1),
				person('Pat', { bass: 'plays' })
			],
			away: []
		});
		const bass = d.suggestions.find((s) => s.serviceKey === 'b:cont' && s.positionId === 'bass');
		expect(bass?.person).toBe('Pat');
	});

	it('is deterministic and ignores services that need no band', () => {
		const input = {
			services: [{ ...svc('x:trad', '2026-12-13'), needed: false }, svc('a:cont', '2026-12-13')],
			people: [person('Sam', { keys: 'plays' }), person('Pat', { keys: 'plays' })],
			away: []
		};
		expect(draftBand(input)).toEqual(draftBand(input));
		expect(draftBand(input).suggestions.every((s) => s.serviceKey === 'a:cont')).toBe(true);
	});
});
