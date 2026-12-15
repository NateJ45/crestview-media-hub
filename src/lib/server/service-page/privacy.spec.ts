// What a person may not see is not in the page data (docs/SERVICE-PAGE-PLAN.md section 3). The whole
// payload of the service page is read as an AV volunteer, a band guest, a Creative guest, the
// pastor and a guardian looking at a child's hub, on a date with someone away, someone who said
// they can't take a band seat, and a person with a last name. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { serviceKey } from '#lib/band.js';
import { ensureBandServices, setBandMember, setBandSlot } from '../band-rota';
import { memoryD1 } from '../d1-sqlite.testutil';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import { loadServicePage } from './index';
import type { ServiceViewer } from './context';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';

async function ready() {
	const s = structuredClone(fixture) as Snapshot;
	const row = s.services.find((x) => x.id === SUNDAY)!;
	// Sam is away on the Sunday (the fixture says so) and sits in a band seat they said they can't take.
	row.slots.contSound = 'Jordan Rivera';
	for (const rota of ['Jordan Rivera'])
		s.people.push({ ...s.people[0], rota, full: rota, status: 'On rota' });
	const db = memoryD1();
	await seedRota(db, s);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	await setBandMember(db, { rota: 'Sam', on: true, expected: false, by: 'Pat' });
	await ensureBandServices(db, '2026-11-20', '2027-01-31', 'Pat');
	const key = serviceKey(SUNDAY, 'cont');
	await setBandSlot(db, {
		serviceKey: key,
		positionId: 'drums',
		seat: 1,
		person: 'Sam',
		expected: '',
		by: 'Pat'
	});
	db.raw
		.prepare(
			`INSERT INTO band_declines (service_key, rota, position_id, seat, declined_at) VALUES (?, 'Sam', 'drums', 1, '2026-12-02T00:00:00Z')`
		)
		.run(key);
	return db;
}

const viewers: Record<string, ServiceViewer> = {
	'an AV volunteer': { roles: ['volunteer'], rota: 'Lee', person: 'Lee', acting: false },
	'a band guest': {
		roles: ['guest', 'worship:member'] as AnyRole[],
		rota: '',
		person: 'guest:g1',
		acting: false
	},
	'a Creative guest': {
		roles: ['guest', 'creative:member'] as AnyRole[],
		rota: '',
		person: 'guest:g2',
		acting: false
	},
	'the pastor': {
		roles: ['guest', 'pastor'] as AnyRole[],
		rota: '',
		person: 'guest:p1',
		acting: false
	},
	'a guardian looking at a child': {
		roles: ['volunteer', 'acting'] as AnyRole[],
		rota: 'Lee',
		person: 'Lee',
		acting: true
	}
};

describe('the service page payload', () => {
	for (const [who, viewer] of Object.entries(viewers)) {
		it(`for ${who} carries no decliner, no last name and no address`, async () => {
			const db = await ready();
			const data = await loadServicePage(db, viewer, SUNDAY, TODAY);
			const { away, ...people } = data.people!;
			const text = JSON.stringify({ ...data, people });
			expect(text).not.toMatch(/\bSam\b/);
			expect(text).not.toContain('Rivera');
			expect(text).not.toContain('@');
			expect(text).toContain('Jordan');
			// Later slices' parts are not in the data at all.
			expect([data.order, data.times, data.files, data.lead]).toEqual([null, null, null, null]);
			// The away names stay with the readers of the rota.
			if (who === 'the pastor') expect(away).toEqual({ count: 1, names: ['Sam'] });
			else expect(away).toBeNull();
		});
	}

	it('gives a leader the away names, and still no decliner or last name elsewhere', async () => {
		const db = await ready();
		const data = await loadServicePage(
			db,
			{ roles: ['admin'], rota: 'Pat', person: 'Pat', acting: false },
			SUNDAY,
			TODAY
		);
		expect(data.people!.away).toEqual({ count: 1, names: ['Sam'] });
		const { away: _away, ...people } = data.people!;
		expect(JSON.stringify(people)).not.toMatch(/\bSam\b|Rivera/);
	});
});
