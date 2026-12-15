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
	cantHref,
	needsLabel,
	railPlan,
	railWorkspace,
	liveRailWords,
	shouldPollLive,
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

describe('the quick action', () => {
	it('links to the one Sunday, and only navigates', () => {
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
		expect(railWorkspace(['coordinator'], '/worship-team/news')).toBe('worship');
		expect(railWorkspace(['volunteer'], '/my')).toBe('team');
		expect(railWorkspace(['guest', 'worship'], '/wiki')).toBe('worship');
		expect(railWorkspace(['volunteer', 'worship'], '/wiki')).toBe('team');
	});
});

describe('what each role sees in the rail', () => {
	it('gives a volunteer the bell and "I can\'t make it"', () => {
		const p = railPlan(['volunteer'], 'team', mine);
		expect(p).toMatchObject({ bell: true, quick: 'cant', sync: false });
		expect(p.lampHref).toBe('/my/schedule/next');
	});
	it('gives no quick action when there is nothing to miss', () => {
		const p = railPlan(['volunteer'], 'team', none);
		expect(p).toMatchObject({ bell: true, quick: null });
	});
	it('gives a leader the offline notice, not "I can\'t make it"', () => {
		const p = railPlan(['coordinator'], 'admin', { sunday, needs: 3 });
		expect(p).toMatchObject({ bell: true, quick: null, sync: true });
		const team = railPlan(['coordinator'], 'team', { sunday, needs: 3 });
		expect(team.quick).toBe('cant');
		expect(team.sync).toBe(false);
	});
	it('gives the worship workspace no quick action', () => {
		const p = railPlan(['volunteer', 'worship'], 'worship', mine);
		expect(p.quick).toBeNull();
		expect(p.bell).toBe(true);
	});
	it('gives a worship-only guest the bell too, and church staff only search and the profile', () => {
		const worship = railPlan(['guest', 'worship'], 'worship', none);
		expect(worship).toMatchObject({ bell: true, quick: null, sync: false });
		expect(worship.lampHref).toBe('/worship-team');
		const staff = railPlan(['guest', 'viewer'], 'team', none);
		expect(staff).toMatchObject({ bell: false, quick: null, sync: false });
		expect(staff.lampHref).toBeNull();
	});
	it('never offers the offline notice to an editor without the rota', () => {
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
		expect(labels(['coordinator'], 'team')).toEqual(['Switch to Worship']);
		expect(labels(['coordinator'], 'admin')).toEqual(['Switch to My Sundays', 'Switch to Worship']);
		expect(labels(['volunteer'], 'team')).toEqual([]);
		// Leaders with a home lead from inside it: no "Switch to Leaders" row (lead-nav.ts).
		expect(labels(['guest', 'worshipLead'], 'worship')).toEqual([]);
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
		expect(shouldPollLive('live', live, '/my/schedule/2027-03-07/live')).toBe(false);
		// The service page has no live strip of its own, so the rail keeps asking there.
		expect(shouldPollLive('live', live, '/my/schedule/2027-03-07')).toBe(true);
		expect(shouldPollLive('live', live, '/worship-team/order')).toBe(false);
	});
});
