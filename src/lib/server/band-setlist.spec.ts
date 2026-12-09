// Setlists (step 4): add, edit, order and take off songs, https-only links, a key per singer, the
// learned tick, and the licensing use a save logs. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import { ensureBandServices, listBandServices, setBandMember, setBandSlot } from './band-rota';
import {
	cleanKey,
	cleanLink,
	learnedFor,
	listSetlist,
	moveSetlistRow,
	removeSetlistRow,
	saveSetlistRow,
	setLearned,
	setSingerKey
} from './band-setlist';
import { listSongs, usesBetween } from './licensing';

const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn'])
		s.people.push({
			rota,
			full: `${rota} Example`,
			status: 'Not on rota',
			email: `${rota.toLowerCase()}.band@example.com`,
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
			until: null,
			colour: ''
		});
	return s;
};

async function ready() {
	const db = memoryD1();
	await seedRota(db, snap());
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Bailey', 'Quinn'])
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
	await ensureBandServices(db, '2026-11-20', '2026-12-31', 'Pat');
	const svc = (await listBandServices(db, '2026-11-20', '2026-12-31')).find(
		(s) => s.kind === 'cont' && s.needed
	)!;
	const seat = svc.seats[0];
	await setBandSlot(db, {
		serviceKey: svc.key,
		positionId: seat.positionId,
		seat: seat.seat,
		person: 'Bailey',
		expected: '',
		by: 'Pat'
	});
	return { db, key: svc.key, date: svc.date };
}

const add = (db: D1Database, serviceKey: string, over = {}) =>
	saveSetlistRow(db, {
		serviceKey,
		title: 'Placeholder Song',
		songKey: 'G',
		bpm: '72',
		chartUrl: '',
		recordingUrl: '',
		by: 'Pat',
		...over
	});

describe('cleaning', () => {
	it('accepts real keys and https links only', () => {
		expect(['C', 'F#', 'Bb', 'Am', 'C#m', ''].map(cleanKey)).toEqual([
			'C',
			'F#',
			'Bb',
			'Am',
			'C#m',
			''
		]);
		expect(cleanKey('H')).toBeNull();
		expect(cleanLink('https://example.com/chart.pdf')).toBe('https://example.com/chart.pdf');
		for (const bad of [
			'http://example.com',
			'javascript:alert(1)',
			'//example.com',
			'https://u:p@example.com',
			'/local'
		])
			expect(cleanLink(bad)).toBeNull();
		expect(cleanLink('')).toBe('');
	});
});

describe('the list', () => {
	it('adds, edits, orders and takes off songs', async () => {
		const { db, key } = await ready();
		const a = await add(db, key);
		const b = await add(db, key, { title: 'Second Song', songKey: 'D' });
		expect(a.ok && b.ok).toBe(true);
		expect((await listSetlist(db, key)).map((s) => s.title)).toEqual([
			'Placeholder Song',
			'Second Song'
		]);
		await moveSetlistRow(db, {
			serviceKey: key,
			id: (b as { id: number }).id,
			dir: 'up',
			by: 'Pat'
		});
		expect((await listSetlist(db, key)).map((s) => s.title)).toEqual([
			'Second Song',
			'Placeholder Song'
		]);
		await saveSetlistRow(db, {
			serviceKey: key,
			id: (a as { id: number }).id,
			title: 'Renamed',
			songKey: 'A',
			bpm: '',
			chartUrl: 'https://example.com/c',
			recordingUrl: '',
			by: 'Pat'
		});
		expect((await listSetlist(db, key)).find((s) => s.title === 'Renamed')?.chartUrl).toBe(
			'https://example.com/c'
		);
		expect(
			await removeSetlistRow(db, { serviceKey: key, id: (b as { id: number }).id, by: 'Pat' })
		).toBe(true);
		expect(await listSetlist(db, key)).toHaveLength(1);
	});

	it('refuses a bad key, tempo or link and names the field', async () => {
		const { db, key } = await ready();
		expect(await add(db, key, { songKey: 'Z' })).toEqual({
			ok: false,
			reason: 'invalid',
			field: 'key'
		});
		expect(await add(db, key, { bpm: '9' })).toEqual({
			ok: false,
			reason: 'invalid',
			field: 'bpm'
		});
		expect(await add(db, key, { chartUrl: 'http://example.com' })).toEqual({
			ok: false,
			reason: 'invalid',
			field: 'chart'
		});
		expect(await add(db, key, { title: ' ' })).toEqual({
			ok: false,
			reason: 'invalid',
			field: 'title'
		});
	});

	it('logs the song for licensing on save', async () => {
		const { db, key, date } = await ready();
		await add(db, key);
		expect((await listSongs(db)).map((s) => s.title)).toContain('Placeholder Song');
		expect((await usesBetween(db, date, date)).length).toBe(1);
	});
});

describe('keys and the learned tick', () => {
	it('a singer sets their own key, shown by first name, and can clear it', async () => {
		const { db, key } = await ready();
		const id = ((await add(db, key)) as { id: number }).id;
		expect(
			(await setSingerKey(db, { setlistId: id, rota: 'Bailey', songKey: 'E', by: 'Bailey' })).ok
		).toBe(true);
		let row = (await listSetlist(db, key, 'Bailey'))[0];
		expect(row.keys).toEqual([{ first: 'Bailey', songKey: 'E', mine: true }]);
		expect(row.myKey).toBe('E');
		expect(JSON.stringify(row)).not.toContain('Example');
		expect(
			await setSingerKey(db, { setlistId: id, rota: 'Bailey', songKey: 'Q', by: 'Bailey' })
		).toEqual({ ok: false, reason: 'invalid' });
		await setSingerKey(db, { setlistId: id, rota: 'Bailey', songKey: '', by: 'Bailey' });
		row = (await listSetlist(db, key, 'Bailey'))[0];
		expect(row.keys).toEqual([]);
		expect(
			await setSingerKey(db, { setlistId: id, rota: 'Nobody', songKey: 'E', by: 'x' })
		).toEqual({ ok: false, reason: 'not-member' });
	});

	it('learned works only on a service the person holds, and can be taken back', async () => {
		const { db, key } = await ready();
		expect(await setLearned(db, { rota: 'Quinn', serviceKey: key, on: true })).toBe(false);
		expect(await setLearned(db, { rota: 'Bailey', serviceKey: key, on: true })).toBe(true);
		expect((await learnedFor(db, [key], 'Bailey')).get(key)).toEqual({
			mine: true,
			names: ['Bailey']
		});
		await setLearned(db, { rota: 'Bailey', serviceKey: key, on: false });
		expect((await learnedFor(db, [key], 'Bailey')).get(key)).toBeUndefined();
	});
});
