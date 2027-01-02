// The pure side of the leader part of the service page: who leads which team, how candidates are
// ranked and shared out, and the fixed words. Placeholder names only.
import { describe, expect, it } from 'vitest';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import {
	askedTodayWords,
	bannerWords,
	canStep,
	fewestOf,
	leadTeams,
	messageWords,
	nudgeWords,
	nudgedWords,
	remindWords,
	remindedWords,
	placeOf,
	putOnWords,
	rankCandidates,
	sharePicks,
	stepWords,
	undoStopWords,
	type LeadSeat
} from './service-lead';

const roles = (...r: Parameters<typeof rolesOf>): AnyRole[] => rolesOf(...r);

describe('who leads which team on the page', () => {
	it('gives each leader their own team and nobody else a button', () => {
		expect(leadTeams(roles('coordinator'), true)).toEqual(['av']);
		expect(leadTeams(roles('volunteer', [], ['creative:member', 'creative:lead']), true)).toEqual([
			'creative'
		]);
		expect(leadTeams(roles('volunteer', [], ['worship:member', 'worship:lead']), true)).toEqual([
			'band'
		]);
		expect(leadTeams(roles('admin'), true)).toEqual(['av', 'band', 'creative']);
		expect(leadTeams(roles('volunteer'), true)).toEqual([]);
	});

	it('leaves the band out while its rota is switched off', () => {
		expect(leadTeams(roles('admin'), false)).toEqual(['av', 'creative']);
	});
});

describe('ranking and sharing', () => {
	const c = (name: string, lastServed: string | null, learning = false) => ({
		name,
		lastServed,
		learning
	});

	it('puts the person longest since they served first, a person never seen before that, learners last', () => {
		const ranked = rankCandidates([
			c('Pat', '2026-11-22'),
			c('Sam', null),
			c('Jordan', '2026-10-04'),
			c('Lee', null, true)
		]);
		expect(ranked.map((x) => x.name)).toEqual(['Sam', 'Jordan', 'Pat', 'Lee']);
	});

	it('keeps the fill list order when two have served the same day', () => {
		const ranked = rankCandidates([c('B', '2026-11-22'), c('A', '2026-11-22')]);
		expect(ranked.map((x) => x.name)).toEqual(['B', 'A']);
	});

	it('suggests one person once on a service row, and keeps a preferred pick that is still free', () => {
		const picks = sharePicks([
			{ key: 'r|a', rowId: 'r', candidates: [{ name: 'Sam' }, { name: 'Pat' }] },
			{
				key: 'r|b',
				rowId: 'r',
				candidates: [{ name: 'Sam' }, { name: 'Jordan' }],
				prefer: 'Jordan'
			},
			{ key: 'r|c', rowId: 'r', candidates: [{ name: 'Sam' }] },
			{ key: 's|a', rowId: 's', candidates: [{ name: 'Sam' }] }
		]);
		expect(Object.fromEntries(picks)).toEqual({ 'r|a': 'Sam', 'r|b': 'Jordan', 's|a': 'Sam' });
	});

	it('does not suggest someone already on that row', () => {
		const picks = sharePicks(
			[{ key: 'r|a', rowId: 'r', candidates: [{ name: 'Sam' }, { name: 'Pat' }] }],
			new Map([['r', new Set(['Sam'])]])
		);
		expect(picks.get('r|a')).toBe('Pat');
	});
});

describe('the fixed words', () => {
	it('say counts in plain words', () => {
		expect(putOnWords(1)).toBe('Put on 1 person');
		expect(putOnWords(2)).toBe('Put on 2 people');
		expect(bannerWords(2, 'AV Team')).toBe('Put on 2 people, AV Team.');
		expect(nudgeWords(3)).toBe('Remind people who have not answered (3)');
		expect(remindWords(['Sam'])).toBe('Remind Sam');
		expect(remindWords(['Sam', 'Pat', 'Lee'])).toBe('Remind 3 people');
		expect(remindedWords(3)).toBe('Reminded 3 people.');
		expect(remindedWords(1, 'Sam')).toBe('Reminded Sam.');
		expect(remindedWords(0, 'Sam')).toBe('Sam has answered already.');
		expect(nudgedWords(0)).toContain('answered already');
		expect(askedTodayWords('9:40 am')).toContain('9:40 am');
		expect(undoStopWords('Pat')).toContain('Pat is on it now');
		expect(messageWords({ team: 'AV Team', day: 'Sunday 6 December', names: ['Sam', 'Pat'] })).toBe(
			'AV Team, Sunday 6 December. On: Sam, Pat. '
		);
	});

	it('has no em-dash anywhere in what a person reads', () => {
		const all = [
			putOnWords(2),
			nudgedWords(3),
			askedTodayWords(''),
			undoStopWords(''),
			messageWords({ team: 'A', day: 'B', names: [] })
		].join(' ');
		expect(all).not.toContain('—');
	});
});

describe('how many are needed', () => {
	const band = (seat: number, person = '', key = '2026-12-06:cont') =>
		({
			slot: null,
			person,
			band: { serviceKey: key, positionId: 'drums', seat, version: 0 }
		}) as unknown as LeadSeat;
	const rota = (slot: string, person = '') => ({ slot, person, band: null }) as unknown as LeadSeat;
	it('names the job a place is for', () => {
		expect(placeOf(rota('tradPro'))).toEqual({ part: 'trad', job: 'pro' });
		expect(placeOf(rota('trad:pro:2'))).toEqual({ part: 'trad', job: 'pro' });
		expect(placeOf(band(1))).toEqual({ part: '2026-12-06:cont', job: 'drums' });
	});
	it('is a number of its own for any rota date, and for the band on a Sunday', () => {
		expect(canStep(rota('tradPro'), '2026-12-24')).toBe(true);
		expect(canStep(band(1), '2026-12-06')).toBe(true);
		expect(canStep(band(1), '2026-12-24')).toBe(false);
	});
	it('goes down only over an open place, for the band the last one', () => {
		expect(fewestOf([rota('tradPro', 'Sam'), rota('trad:pro:2'), rota('trad:pro:3')])).toBe(1);
		expect(fewestOf([rota('tradPro', 'Sam')])).toBe(1);
		expect(fewestOf([band(1, 'Sam'), band(2), band(3)])).toBe(1);
		expect(fewestOf([band(1), band(2, 'Sam'), band(3)])).toBe(2);
		expect(fewestOf([rota('tradPro')])).toBe(0);
		expect(fewestOf([])).toBe(0);
		expect([1, -1, 3, -2].map(stepWords)).toEqual([
			'One more needed.',
			'One fewer needed.',
			'3 more needed.',
			'2 fewer needed.'
		]);
	});
});
