// The Schedule check (docs/REFERENCE.md "AV rota in the hub"): the list agrees with compareAv's
// counts, words each difference, and never shows a hidden value. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { compareAv, importAv } from './av-rota';
import { avDifferences, countDiffs } from './av-check';

const snap = () => structuredClone(fixture) as Snapshot;

describe('avDifferences', () => {
	it('is empty when the tables match the Sheet', async () => {
		const db = memoryD1();
		await importAv(db, snap());
		expect(await avDifferences(db, snap())).toEqual([]);
	});

	it('lists each difference, the same count as compareAv in every area', async () => {
		const db = memoryD1();
		await importAv(db, snap());
		const s = snap();
		s.services[1].slots.tradSound = 'Alex';
		s.services[0].standby = 'Pat';
		s.people[0].status = 'Off rota';
		s.people[0].email = 'someone@example.com';
		s.people[0].full = 'Placeholder Person';
		s.people.push({ ...s.people[1], rota: 'Quinn' });
		s.training[0].sound = s.training[0].sound === 'Trained' ? 'Training' : 'Trained';
		s.setup.swapDate = '2027-06-01';
		s.setup.specials.pop();
		const diffs = await avDifferences(db, s);
		expect(countDiffs(diffs)).toEqual(await compareAv(db, s));

		const slot = diffs.find((d) => d.field === 'Sound, Traditional');
		expect(slot).toMatchObject({ area: 'sundays', date: s.services[1].date, sheet: 'Alex' });
		expect(diffs.find((d) => d.field === 'Standby')?.sheet).toBe('Pat');
		expect(diffs.find((d) => d.row === 'Quinn')).toMatchObject({ missing: 'hub' });
		expect(diffs.find((d) => d.area === 'specials')).toMatchObject({ missing: 'sheet' });
		const rota = snap().people.find((p) => p.full === s.training[0].name)?.rota;
		expect(diffs.find((d) => d.area === 'training')?.row).toBe(`${rota}, Sound`);
		// Sundays come in date order.
		const dates = diffs.filter((d) => d.area === 'sundays').map((d) => d.date);
		expect(dates).toEqual([...dates].sort());
	});

	it('never shows an email, a guardian or a full name', async () => {
		const db = memoryD1();
		await importAv(db, snap());
		const s = snap();
		s.people[0].email = 'someone@example.com';
		s.people[0].full = 'Placeholder Person';
		s.people[0].guardian = 'A Guardian';
		s.training.push({ ...s.training[0], name: 'Nobody Onroster' });
		const words = JSON.stringify(await avDifferences(db, s));
		expect(words).not.toContain('example.com');
		expect(words).not.toContain('Placeholder Person');
		expect(words).not.toContain('A Guardian');
		expect(words).not.toContain('Onroster');
		expect(words).toContain('(differs)');
	});

	it('never writes', async () => {
		const db = memoryD1();
		await importAv(db, snap());
		const before = db.raw.prepare('SELECT count(*) AS n FROM av_history').get();
		const s = snap();
		s.services[0].slots.tradPro = 'Alex';
		await avDifferences(db, s);
		expect(db.raw.prepare('SELECT count(*) AS n FROM av_history').get()).toEqual(before);
		expect(await compareAv(db, s)).toMatchObject({ sundays: 1 });
	});
});
