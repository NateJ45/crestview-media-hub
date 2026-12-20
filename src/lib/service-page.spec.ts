// The service page's pure rules: counting, folding, team order for one, two and no teams, names,
// the tab list and dates. Placeholder names only.
import { describe, expect, it } from 'vitest';
import {
	UNKNOWN_NAME,
	blockFolded,
	countSeats,
	dayShort,
	dayTitle,
	displayNames,
	tallyWords,
	foldedWords,
	isServiceDate,
	orderCards,
	orderPath,
	placesWords,
	servicePath,
	serviceFromParam,
	tabsFor,
	yourTeams,
	type PageTeam,
	type PersonSeat,
	type ServicePageData
} from './service-page';

const seat = (over: Partial<PersonSeat> = {}): PersonSeat => ({
	key: 'k',
	job: 'Sound',
	name: 'Sam',
	mark: 'yes',
	you: false,
	tone: null,
	optional: false,
	...over
});

describe('dates and addresses', () => {
	it('accepts a real date and refuses a malformed or impossible one', () => {
		expect(isServiceDate('2026-12-20')).toBe(true);
		expect(isServiceDate('2026-02-30')).toBe(false);
		expect(isServiceDate('2026-13-01')).toBe(false);
		expect(isServiceDate('next')).toBe(false);
		expect(isServiceDate('2026-12-2')).toBe(false);
		expect(isServiceDate('2026-12-20x')).toBe(false);
	});
	it('words a date and builds the path, keeping the tab it is given', () => {
		expect(dayTitle('2026-12-20')).toBe('Sunday, December 20');
		expect(dayShort('2027-01-10')).toBe('January 10');
		expect(servicePath('2026-12-20')).toBe('/my/schedule/2026-12-20');
		expect(servicePath('2026-12-20', 'people')).toBe('/my/schedule/2026-12-20?tab=people');
		expect(servicePath('2026-12-20', 'order')).toBe('/my/schedule/2026-12-20?tab=order');
	});
});

describe('counting', () => {
	it('counts places, yes answers, and leaves an open optional seat out', () => {
		const seats = [
			seat({ key: 'a', mark: 'yes' }),
			seat({ key: 'b', mark: 'wait' }),
			seat({ key: 'c', mark: 'open' }),
			seat({ key: 'd', mark: 'open', optional: true }),
			seat({ key: 'e', mark: 'yes', optional: true })
		];
		expect(countSeats(seats)).toEqual({ total: 4, filled: 3, yes: 2 });
	});
	it('says it in words', () => {
		expect(placesWords(10, 12)).toBe('10 of 12 places filled');
		expect(placesWords(1, 1)).toBe('1 of 1 place filled');
	});
});

describe('folding', () => {
	const full = { total: 11, filled: 11, yes: 11, mine: false };
	it('folds a full service where everyone said yes', () => {
		expect(blockFolded(full, '2026-12-20', '2026-12-13')).toBe(true);
	});
	it('does not fold when someone has not answered or a place is open', () => {
		expect(blockFolded({ ...full, yes: 10 }, '2026-12-20', '2026-12-13')).toBe(false);
		expect(blockFolded({ ...full, filled: 10, yes: 10 }, '2026-12-20', '2026-12-13')).toBe(false);
	});
	it('keeps your own team open on the day itself, folds it before', () => {
		expect(blockFolded({ ...full, mine: true }, '2026-12-20', '2026-12-20')).toBe(false);
		expect(blockFolded({ ...full, mine: true }, '2026-12-20', '2026-12-19')).toBe(true);
	});
	it('never folds a service with no places', () => {
		expect(blockFolded({ total: 0, filled: 0, yes: 0, mine: false }, 'a', 'b')).toBe(false);
	});
	it('names each team with its count', () => {
		expect(
			foldedWords({
				cards: [
					{ label: 'AV Team', filled: 4, total: 4 },
					{ label: 'Band', filled: 5, total: 5 }
				] as never
			})
		).toBe('AV Team 4 of 4, Band 5 of 5');
	});
});

describe('team order', () => {
	const card = (team: PageTeam, yours: boolean) => ({ team, yours });
	const all = [card('creative', false), card('band', false), card('av', false)];
	const order = (xs: { team: PageTeam; yours: boolean }[]) => orderCards(xs).map((c) => c.team);

	it('is AV, Band, Creative when none is yours (the pastor)', () => {
		expect(order(all)).toEqual(['av', 'band', 'creative']);
		expect([...yourTeams(['pastor'], [])]).toEqual([]);
	});
	it('puts a team added in the hub after the three, or first when it is yours', () => {
		const four = [{ team: 'xyz', yours: false }, ...all];
		expect(orderCards(four).map((c) => c.team)).toEqual(['av', 'band', 'creative', 'xyz']);
		expect(orderCards([...all, { team: 'xyz', yours: true }])[0].team).toBe('xyz');
		// A role on a team that is not there makes nothing yours.
		expect([...yourTeams(['guest', 'xyz:lead'], [])]).toEqual([]);
	});
	it('puts one team first', () => {
		const mine = yourTeams(['creative:member'], []);
		expect(order(all.map((c) => ({ ...c, yours: mine.has(c.team) })))).toEqual([
			'creative',
			'av',
			'band'
		]);
	});
	it('opens two teams, yours first in the fixed order, then the rest', () => {
		const mine = yourTeams(['volunteer', 'worship:member'], []);
		expect([...mine].sort()).toEqual(['av', 'band']);
		expect(order(all.map((c) => ({ ...c, yours: mine.has(c.team) })))).toEqual([
			'av',
			'band',
			'creative'
		]);
	});
	it('counts a team you hold a seat in that day, whatever your roles', () => {
		expect([...yourTeams(['guest'], ['band'])]).toEqual(['band']);
	});
});

describe('names', () => {
	const full = (m: Record<string, string>) => (p: string) => m[p] ?? p;
	it('is a first name for everyone', () => {
		const n = displayNames(['Sam Kim', 'Pat'], full({}));
		expect(n.get('Sam Kim')).toBe('Sam');
		expect(n.get('Pat')).toBe('Pat');
	});
	it('adds the last initial only when two people share a first name', () => {
		const n = displayNames(['Sam Kim', 'Sam Lopez', 'Pat'], full({}));
		expect(n.get('Sam Kim')).toBe('Sam K.');
		expect(n.get('Sam Lopez')).toBe('Sam L.');
		expect(n.get('Pat')).toBe('Pat');
	});
	it('reads a guest by the name on their sign-in, and an address as the team', () => {
		const n = displayNames(
			['guest:1', 'guest:2', 'guest:3'],
			full({ 'guest:1': 'Jordan Fox', 'guest:2': 'sam@example.com', 'guest:3': '' })
		);
		expect(n.get('guest:1')).toBe('Jordan');
		expect(n.get('guest:2')).toBe(UNKNOWN_NAME);
		expect(n.get('guest:3')).toBe(UNKNOWN_NAME);
	});
	it('never returns a last name unless it is only an initial', () => {
		const n = displayNames(['Sam Kim', 'Sam Lopez'], full({}));
		for (const v of n.values()) expect(v).not.toMatch(/Kim|Lopez/);
	});
});

describe('tabs', () => {
	const data = (over: Partial<ServicePageData> = {}) =>
		({
			people: {},
			order: null,
			times: null,
			files: null,
			shoots: null,
			...over
		}) as ServicePageData;
	const ids = (over: Partial<ServicePageData>) => tabsFor(data(over)).map((t) => t.id);
	it('draws Teams alone while the other parts are null', () => {
		expect(tabsFor(data())).toEqual([{ id: 'people', label: 'Teams' }]);
	});
	it('draws a view once its part exists, in the menu order', () => {
		expect(
			ids({
				files: { notes: [{}] } as never,
				times: {} as never,
				shoots: {} as never,
				order: {} as never
			})
		).toEqual(['order', 'people', 'times', 'shoots', 'files', 'notes']);
	});
	it('has no Notes view on a date without a team note to show', () => {
		expect(ids({ files: { notes: [] } as never })).toEqual(['people', 'files']);
	});
});

describe('serviceFromParam and orderPath', () => {
	it('reads the words a link uses for a service', () => {
		expect(serviceFromParam('Traditional')).toBe('Traditional');
		expect(serviceFromParam(' trad ')).toBe('Traditional');
		expect(serviceFromParam('CONTEMPORARY')).toBe('Contemporary');
		expect(serviceFromParam('cont')).toBe('Contemporary');
		expect(serviceFromParam('2026-12-20|Traditional')).toBeNull();
		expect(serviceFromParam(null)).toBeNull();
	});
	it('builds the Order tab address on one service', () => {
		expect(orderPath('2026-12-20', 'Traditional')).toBe(
			'/my/schedule/2026-12-20?tab=order&service=Traditional'
		);
		expect(orderPath('2026-12-20')).toBe('/my/schedule/2026-12-20?tab=order');
	});
});

describe('tallyWords', () => {
	it('says yes alone when everyone filled has answered', () => {
		expect(tallyWords(3, 3)).toBe('3 yes');
	});
	it('adds those still waiting, and never goes negative', () => {
		expect(tallyWords(2, 3)).toBe('2 yes, 1 waiting');
		expect(tallyWords(0, 2)).toBe('0 yes, 2 waiting');
		expect(tallyWords(4, 3)).toBe('4 yes');
	});
});
