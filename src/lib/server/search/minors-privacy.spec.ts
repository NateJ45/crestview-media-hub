// The under-18 module's rules against the search index: whatever is recorded about a guardian,
// consent or the under-18 mark never becomes a search row, a result or an answer. Placeholder
// values only.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { saveGuardian, markMinor, saveConsent } from '../minors.js';
import { refreshIndex, reindexAll } from './refresh';
import { runSearch } from './run';
import { AS, seedSearch, TODAY } from './seed.testutil';

const GUARDIAN = {
	name: 'Zebulon Guardianplaceholder',
	relationship: 'Aunt-placeholder',
	phone: '555 010 7777',
	email: 'guardian-placeholder@example.org',
	copy: true
};
const SECRETS = [
	GUARDIAN.name,
	GUARDIAN.relationship,
	GUARDIAN.phone,
	'555-010-7777',
	GUARDIAN.email
];
const NOW = new Date('2026-11-21T12:00:00Z');

let db: Awaited<ReturnType<typeof seedSearch>>;
beforeAll(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	db = await seedSearch();
	expect((await markMinor(db, 'Jordan', '2027-03', 'Pat', NOW)).ok).toBe(true);
	expect((await saveGuardian(db, 'Jordan', GUARDIAN, 'Pat', NOW)).ok).toBe(true);
	await saveConsent(
		db,
		'Jordan',
		{ team: 'yes', website: 'no', social: '', sharing: 'no' },
		'Pat',
		NOW
	);
	await refreshIndex(db, { today: TODAY });
	await reindexAll(db, TODAY);
});

const rows = () => db.raw.prepare(`SELECT * FROM search_units`).all();

describe('under 18s and the search index', () => {
	it('holds no guardian value, email address or phone number in any row', () => {
		const all = JSON.stringify(rows());
		for (const s of SECRETS) expect(all, s).not.toContain(s);
		expect(all).not.toMatch(/[\w.-]+@[\w.-]+\.[a-z]{2,}/i);
		expect(all).not.toMatch(/\b\d{3}[ -]\d{3}[ -]\d{4}\b/);
	});

	it('does not say who is under 18 on a person row', () => {
		const people = JSON.stringify(
			(rows() as { kind: string }[]).filter((r) => r.kind === 'person')
		).toLowerCase();
		for (const w of ['under 18', 'under-18', 'minor', 'guardian', '2027-03', 'consent'])
			expect(people, w).not.toContain(w);
	});

	it('never returns a guardian value or the mark in results, for any role', async () => {
		for (const who of Object.keys(AS) as (keyof typeof AS)[]) {
			for (const q of ['Zebulon', 'guardian', '555 010', 'under 18', 'Jordan', 'Aunt']) {
				const r = JSON.stringify(await runSearch(db, AS[who], q, { perGroup: 20 }));
				for (const s of SECRETS) expect(r, `${who} ${q} ${s}`).not.toContain(s);
			}
		}
	});
});
