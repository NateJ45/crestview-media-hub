import { describe, expect, it, vi } from 'vitest';

// Calling a service is shelved (src/lib/sunday-shelf.ts). The feature keeps its tests: these
// run with the shelf lifted, and sunday-shelf.spec.ts covers what the shelf hides.
vi.mock('#lib/sunday-shelf.js', () => ({
	SHELVED_SUNDAY: [],
	SHELVED_ADMIN: [],
	sundayShelved: () => false
}));

import {
	badgeCount,
	bellLabel,
	beThereWords,
	cantHref,
	chipDay,
	needsLabel,
	railPlan,
	railWorkspace,
	liveRailWords,
	shouldPollLive,
	sundayChip,
	switchOptions,
	type RailSunday
} from './top-rail';

const sunday: RailSunday = {
	id: '2026-12-06-1',
	date: '2026-12-06',
	role: 'Sound',
	more: 0,
	time: '9:30',
	confirmed: false
};
const mine = { sunday, needs: null };
const none = { sunday: null, needs: null };

describe('the next-Sunday chip words', () => {
	it('writes the day, the job and the time', () => {
		expect(chipDay('2026-12-06')).toBe('Sun, Dec 6');
		expect(sundayChip(sunday).text).toBe('Sun, Dec 6 · Sound · 9:30 am');
		expect(sundayChip({ ...sunday, time: '19:40' }).text).toBe('Sun, Dec 6 · Sound · 7:40 pm');
		expect(sundayChip(sunday).short).toBe('Sun, Dec 6');
	});
	it('counts a second job and drops a missing time', () => {
		const c = sundayChip({ ...sunday, more: 1, time: null });
		expect(c.text).toBe('Sun, Dec 6 · Sound +1');
		expect(c.label).toBe('Your next Sunday: Sun, Dec 6, Sound +1');
	});
	it('says "Not yet" calmly and "I\'ll be there" when confirmed', () => {
		expect(beThereWords(false)).toEqual({ text: 'Not yet', tone: 'neutral' });
		expect(beThereWords(true).text).toBe("I'll be there");
	});
	it('links the quick action to the one Sunday, and only navigates', () => {
		expect(cantHref('a b')).toBe('/my/cant-make-it?id=a%20b');
	});
});

describe('counts', () => {
	it('names the bell and the queue in words', () => {
		expect(bellLabel(0)).toBe('For you');
		expect(bellLabel(3)).toBe('For you, 3 new');
		expect(needsLabel(2)).toBe('Needs you, 2 waiting');
		expect(needsLabel(0)).toBe('Needs you, nothing waiting');
		expect(badgeCount(120)).toBe('99+');
		expect(badgeCount(4)).toBe('4');
	});
});

describe('which workspace a path is', () => {
	it('follows the sidebar rule', () => {
		expect(railWorkspace(['coordinator'], '/admin/schedule')).toBe('admin');
		expect(railWorkspace(['coordinator'], '/worship/news')).toBe('worship');
		expect(railWorkspace(['volunteer'], '/my')).toBe('team');
		expect(railWorkspace(['guest', 'worship'], '/wiki')).toBe('worship');
		expect(railWorkspace(['volunteer', 'worship'], '/wiki')).toBe('team');
	});
});

describe('what each role sees in the rail', () => {
	it('gives a volunteer the chip, the bell and "I can\'t make it"', () => {
		const p = railPlan(['volunteer'], 'team', mine);
		expect(p).toMatchObject({ chip: 'sunday', bell: true, quick: 'cant', sync: false });
		expect(p.lampHref).toBe('/my/this-sunday');
	});
	it('shows a quiet "no Sundays" and no quick action when there is nothing to miss', () => {
		const p = railPlan(['volunteer'], 'team', none);
		expect(p).toMatchObject({ chip: 'none', bell: true, quick: null });
	});
	it('gives a leader "Needs you" and the sync state, not "I can\'t make it"', () => {
		const p = railPlan(['coordinator'], 'admin', { sunday, needs: 3 });
		expect(p).toMatchObject({ chip: 'sunday', bell: true, quick: null, sync: true });
		const team = railPlan(['coordinator'], 'team', { sunday, needs: 3 });
		expect(team.quick).toBe('cant');
		expect(team.sync).toBe(false);
	});
	it('gives the worship workspace no chip and no quick action', () => {
		const p = railPlan(['volunteer', 'worship'], 'worship', mine);
		expect(p.chip).toBeNull();
		expect(p.quick).toBeNull();
		expect(p.bell).toBe(true);
	});
	it('gives a worship-only guest the bell too, and church staff only search and the profile', () => {
		const worship = railPlan(['guest', 'worship'], 'worship', none);
		expect(worship).toMatchObject({ chip: null, bell: true, quick: null, sync: false });
		expect(worship.lampHref).toBe('/worship');
		const staff = railPlan(['guest', 'viewer'], 'team', none);
		expect(staff).toMatchObject({ chip: null, bell: false, quick: null, sync: false });
		expect(staff.lampHref).toBeNull();
	});
	it('never offers "Needs you" to an editor without the rota', () => {
		const p = railPlan(['volunteer', 'editor'], 'admin', { sunday, needs: 2 });
		expect(p.quick).toBeNull();
		expect(p.sync).toBe(false);
	});
});

describe('the workspace switch in the profile menu', () => {
	it('offers the other workspaces and never the one you are in', () => {
		const labels = (
			r: Parameters<typeof switchOptions>[0],
			w: Parameters<typeof switchOptions>[1]
		) => switchOptions(r, w, '/admin/schedule').map((o) => o.label);
		expect(labels(['coordinator'], 'team')).toEqual(['Switch to Worship', 'Switch to Leaders']);
		expect(labels(['coordinator'], 'admin')).toEqual(['Switch to My Sundays', 'Switch to Worship']);
		expect(labels(['volunteer'], 'team')).toEqual([]);
		expect(labels(['guest', 'worshipLead'], 'worship')).toEqual(['Switch to editing']);
		expect(switchOptions(['coordinator'], 'team', '/admin/schedule')[1].href).toBe(
			'/admin/schedule'
		);
	});
});

describe('liveRailWords', () => {
	it('says the item of the run, not the schedule', () => {
		const w = liveRailWords({ service: 'Traditional', item: 3, count: 17 });
		expect(w.word).toBe('Live');
		expect(w.readout).toBe('3 of 17');
		expect(w.aria).toBe('Traditional is live, item 3 of 17');
	});
});

describe('shouldPollLive', () => {
	const live = { service: 'Traditional', item: 1, count: 17 };
	it('keeps asking on a service day, early start included, and while a run is on', () => {
		expect(shouldPollLive('wait', null, '/my')).toBe(true);
		expect(shouldPollLive('setup', null, '/admin')).toBe(true);
		expect(shouldPollLive('live', null, '/my/learn')).toBe(true);
		expect(shouldPollLive('done', live, '/my')).toBe(true);
	});
	it('is quiet on other days and on pages that follow the run over the socket', () => {
		expect(shouldPollLive('off', null, '/my')).toBe(false);
		expect(shouldPollLive('done', null, '/admin')).toBe(false);
		expect(shouldPollLive('live', live, '/my/this-sunday')).toBe(false);
		expect(shouldPollLive('live', live, '/my/this-sunday/order')).toBe(false);
		expect(shouldPollLive('live', live, '/worship/order')).toBe(false);
	});
});
