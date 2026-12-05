// Rota health definitions (docs/REFERENCE.md "Rota health"): shares, pace bands, runs, bench depth,
// the shortfall odds against the capacity memo's worked values, and the what-if formula.
import { describe, expect, it } from 'vitest';
import {
	aheadShare,
	awayRate,
	bench,
	defaultYear,
	heavyMonths,
	JOB_ORDER,
	JOB_SLOTS,
	loadReport,
	paceOf,
	perSunday,
	shortChance,
	soloTrained,
	whatIfShare
} from './rota-health';
import { NOT_NEEDED, type Person, type Service, type Slots, type Training } from './rota-types';

const blank: Slots = {
	tradStream: '',
	tradSound: '',
	tradPro: '',
	tradCamera: '',
	contSound: '',
	contPro: ''
};

let n = 0;
function svc(date: string, slots: Partial<Slots>, extra: Partial<Service> = {}): Service {
	n += 1;
	return {
		id: `r${n}`,
		date,
		special: false,
		note: '',
		slots: { ...blank, ...slots },
		away: [],
		standby: '',
		learning: '',
		...extra
	};
}

function person(rota: string, extra: Partial<Person> = {}): Person {
	return {
		rota,
		full: `${rota} Example`,
		status: 'On rota',
		email: '',
		services: 'Both',
		maxPerMonth: '',
		best: '',
		prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '' },
		until: null,
		colour: '',
		...extra
	};
}

/** Sundays from a start date, n of them. */
function sundays(start: string, count: number): string[] {
	const out: string[] = [];
	const d = new Date(`${start}T00:00:00Z`);
	for (let i = 0; i < count; i++) {
		out.push(d.toISOString().slice(0, 10));
		d.setUTCDate(d.getUTCDate() + 7);
	}
	return out;
}

describe('pace bands', () => {
	it('splits at 1 in 3 and 1 in 2', () => {
		expect(paceOf(1 / 3)).toBe('sustainable');
		expect(paceOf(0.4)).toBe('strained');
		expect(paceOf(0.5)).toBe('strained');
		expect(paceOf(0.51)).toBe('over');
	});
});

describe('loadReport', () => {
	const days27 = sundays('2027-01-03', 4);
	const services = [
		// Sam holds two jobs on one day: counts once.
		svc(days27[0], { tradSound: 'Sam', contSound: 'Sam', tradPro: 'Pat' }),
		svc(days27[1], { tradSound: 'Sam', tradPro: 'Jordan' }),
		svc(days27[2], { tradSound: 'Sam', tradPro: 'Pat' }, { standby: 'Jordan' }),
		svc(days27[3], { tradSound: 'Pat', tradPro: 'Jordan' }),
		// A special service is left out of the shares.
		svc('2027-01-06', { tradSound: 'Jordan' }, { special: true }),
		// Last year.
		svc('2026-12-20', { tradSound: 'Sam' }),
		svc('2026-12-27', { tradSound: 'Sam', tradPro: 'Lee' })
	];
	const people = [
		person('Sam', { maxPerMonth: '2' }),
		person('Pat'),
		person('Jordan'),
		person('Lee', { status: 'Paused' })
	];
	const r = loadReport(services, people, '2026-12-01', 2027);

	it('counts service days and shares, specials out, two jobs once', () => {
		expect(r.team.serviceDays).toBe(4);
		const sam = r.people.find((p) => p.rota === 'Sam')!;
		expect(sam.served).toBe(3);
		expect(sam.share).toBeCloseTo(0.75);
		expect(sam.pace).toBe('over');
		const jordan = r.people.find((p) => p.rota === 'Jordan')!;
		expect(jordan.served).toBe(2); // standby and the special do not count
	});

	it('compares with last year and keeps people who left', () => {
		const sam = r.people.find((p) => p.rota === 'Sam')!;
		expect(sam.prev).toBe(2);
		expect(sam.prevShare).toBe(1);
		const lee = r.people.find((p) => p.rota === 'Lee')!;
		expect(lee.served).toBe(0);
		expect(lee.current).toBe(false);
		expect(r.prevTeam?.everySunday).toBe(1);
	});

	it('runs cross the year boundary', () => {
		const sam = r.people.find((p) => p.rota === 'Sam')!;
		expect(sam.run?.length).toBe(5);
		expect(sam.run?.start).toBe('2026-12-20');
		expect(r.team.longestRun).toBe(3);
	});

	it('flags a month above their own max per month', () => {
		const sam = r.people.find((p) => p.rota === 'Sam')!;
		expect(sam.busiest).toEqual({ month: '2027-01', count: 3 });
		expect(sam.overMax).toBe(true);
		const pat = r.people.find((p) => p.rota === 'Pat')!;
		expect(pat.maxPerMonth).toBeNull();
		expect(pat.overMax).toBe(false);
	});

	it('sorts busiest first and averages the team', () => {
		expect(r.people[0].rota).toBe('Sam');
		expect(r.team.people).toBe(3);
		expect(r.team.avgShare).toBeCloseTo((0.75 + 0.75 + 0.5) / 3);
		expect(r.team.above2).toBe(2);
	});

	it('finds the next Sunday off from today', () => {
		const pat = loadReport(services, people, '2027-01-01', 2027).people.find(
			(p) => p.rota === 'Pat'
		)!;
		expect(pat.nextOff).toBe(days27[1]);
	});
});

describe('defaultYear', () => {
	it('flips to next year in December once its rows exist', () => {
		expect(defaultYear('2026-11-22', [2026, 2027])).toBe(2026);
		expect(defaultYear('2026-12-01', [2026, 2027])).toBe(2027);
		expect(defaultYear('2026-12-01', [2026])).toBe(2026);
	});
});

describe('bench and odds', () => {
	it('matches the memo worked values', () => {
		expect(shortChance(3, 2, 0.05)).toBeCloseTo(0.00725, 4);
		expect(shortChance(3, 2, 0.15)).toBeCloseTo(0.06075, 4);
		expect(shortChance(6, 2, 0.15)).toBeCloseTo(0.000398, 5);
		expect(shortChance(1, 2, 0.05)).toBe(1);
	});

	it('counts jobs a Sunday, trained and learning for On rota people only', () => {
		const days = sundays('2027-01-03', 3);
		const services = days.map((d) => svc(d, { tradCamera: NOT_NEEDED }));
		expect(perSunday(services, 'sound', days)).toBe(2);
		expect(perSunday(services, 'camera', days)).toBe(0);
		const training: Training[] = [
			{ name: 'Sam Example', camera: '', sound: 'Trained', pro: 'Training', stream: '', note: '' },
			{ name: 'Lee Example', camera: '', sound: 'Trained', pro: '', stream: '', note: '' }
		];
		const people = [person('Sam'), person('Lee', { status: 'Paused' })];
		const sound = bench(services, training, people, days, 0.05).find((b) => b.job === 'sound')!;
		expect(sound).toMatchObject({ perSunday: 2, trained: 1, needed: 6, short: 1 });
		const pro = bench(services, training, people, days, 0.05).find((b) => b.job === 'pro')!;
		expect(pro.learning).toBe(1);
	});

	it('works out the real away rate per person', () => {
		const days = sundays('2026-01-04', 2);
		const services = [svc(days[0], {}, { away: ['Sam', 'Pat'] }), svc(days[1], {}, { away: [] })];
		expect(awayRate(services, days, 10)).toBeCloseTo(0.1);
	});
});

describe('what if and the trend number', () => {
	it('follows memo Figure 6', () => {
		expect(whatIfShare(9, 6)).toBeCloseTo(0.7018, 3);
		expect(whatIfShare(15, 4)).toBeCloseTo(0.2807, 3);
		expect(whatIfShare(3, 6)).toBe(1);
	});

	it('averages the share of the days ahead', () => {
		const days = sundays('2027-01-03', 2);
		const services = [
			svc(days[0], { tradSound: 'Sam' }),
			svc(days[1], { tradSound: 'Sam', tradPro: 'Pat' })
		];
		expect(aheadShare(services, '2027-01-01', '2027-12-31')).toBeCloseTo(0.75);
		expect(aheadShare(services, '2028-01-01', '2028-12-31')).toBeNull();
	});
});

describe('Roster until dates', () => {
	it('counts someone leaving Dec 27 this year, not next', () => {
		const services = [
			svc('2026-12-20', { tradSound: 'Lee' }),
			svc('2027-01-03', { tradSound: 'Sam' })
		];
		const people = [person('Lee', { until: '2026-12-27' }), person('Sam')];
		const lee = (y: number) =>
			loadReport(services, people, '2026-12-01', y).people.find((p) => p.rota === 'Lee');
		expect(lee(2026)?.current).toBe(true);
		expect(lee(2027)?.current).toBe(false);
		const training: Training[] = [
			{ name: 'Lee Example', camera: '', sound: 'Trained', pro: '', stream: '', note: '' },
			{ name: 'Sam Example', camera: '', sound: 'Trained', pro: '', stream: '', note: '' }
		];
		const days = ['2027-01-03'];
		expect(bench(services, training, people, days, 0, '2026-12-01')[0].trained).toBe(2);
		expect(bench(services, training, people, days, 0, '2027-01-01')[0].trained).toBe(1);
	});
});

describe('Creative team jobs have no rota slots yet', () => {
	it('are not on the bench, and have no slots to count', () => {
		const days = sundays('2027-01-03', 3);
		const services = days.map((d) => svc(d, {}));
		const jobs = bench(services, [], [person('Sam')], days, 0.05).map((b) => b.job);
		expect(jobs).toEqual(['sound', 'pro', 'stream', 'camera']);
		expect(JOB_ORDER).not.toContain('photo');
		expect(JOB_SLOTS).not.toHaveProperty('video');
		// A caller that passes one anyway gets 0, never a crash.
		expect(perSunday(services, 'photo' as never, days)).toBe(0);
	});
});

describe('the rule of three and months with a lot on', () => {
	const person = (rota: string, maxPerMonth = '4') =>
		({ rota, full: `${rota} Example`, status: 'On rota', maxPerMonth, until: null }) as Person;
	const trained = (rota: string, sound: string) =>
		({ name: `${rota} Example`, sound, camera: '', pro: '', stream: '', note: '' }) as Training;

	it('counts only people who can do the job alone, and flags under three', () => {
		const people = ['Sam', 'Pat', 'Lee', 'Alex'].map((n) => person(n));
		const training = [
			trained('Sam', 'Trained'),
			trained('Pat', 'Trained'),
			trained('Lee', 'Training'),
			trained('Alex', 'Not trained')
		];
		const sound = soloTrained(training, people, '2026-11-21').find((j) => j.job === 'sound');
		expect(sound).toEqual({ job: 'sound', solo: 2, under: true });
		const three = soloTrained(
			[...training.slice(0, 2), trained('Lee', 'Trained')],
			people,
			'2026-11-21'
		).find((j) => j.job === 'sound');
		expect(three).toEqual({ job: 'sound', solo: 3, under: false });
	});

	it('lists more than two in a month, or more than asked, from this month on', () => {
		const rows = [
			...['2026-10-04', '2026-10-11', '2026-10-18'].map((d) => svc(d, { tradSound: 'Sam' })),
			...['2026-12-06', '2026-12-13', '2026-12-20'].map((d) => svc(d, { tradSound: 'Sam' })),
			...['2026-12-06', '2026-12-13'].map((d) => svc(d, { contSound: 'Pat' })),
			...['2026-12-06', '2026-12-13'].map((d) => svc(d, { contPro: 'Lee' }))
		];
		const people = [person('Sam', '5'), person('Pat', '1'), person('Lee', '2')];
		expect(heavyMonths(rows, people, '2026-11-21')).toEqual([
			{ name: 'Sam', month: '2026-12', count: 3, asked: null, beyondAsked: false },
			{ name: 'Pat', month: '2026-12', count: 2, asked: 1, beyondAsked: true }
		]);
	});
});
