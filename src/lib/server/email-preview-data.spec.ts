import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { creativeCover, emailTeamOf, filledOn, rebasePictures } from './email-preview-data';
import type { Service } from '#lib/rota-types.js';

const base = (slots: Record<string, string>): Service =>
	({
		id: 'r1',
		date: '2026-12-06',
		special: false,
		note: '',
		slots,
		away: [],
		standby: '',
		learning: ''
	}) as unknown as Service;

describe('filledOn', () => {
	it('counts service jobs with someone, leaving out jobs not needed (long dash)', () => {
		expect(
			filledOn(
				base({
					tradStream: 'Sam',
					tradSound: 'Pat',
					tradPro: '',
					tradCamera: '—',
					contSound: 'Jordan',
					contPro: ' '
				})
			)
		).toEqual({ filled: 3, total: 5 });
	});
	it('ignores Photo and Video, which are optional', () => {
		expect(filledOn(base({ photo: 'Sam', video: '' })).filled).toBe(0);
	});
});

describe('creativeCover', () => {
	it('counts Photo and Video on Sundays only, leaving out long dashes and old rows', () => {
		const rows = [
			base({ photo: 'Sam', video: '' }),
			base({ photo: '', video: '—' }),
			base({ tradSound: 'Pat' }),
			{ ...base({ photo: 'Pat', video: 'Pat' }), special: true }
		];
		expect(creativeCover(rows)).toEqual({
			photo: { filled: 1, total: 2 },
			video: { filled: 0, total: 1 }
		});
	});
});

describe('emailTeamOf', () => {
	it('is creative only for someone on Creative and not on AV', async () => {
		const db = memoryD1();
		const snap = structuredClone(fixture) as Snapshot;
		const casey = snap.training.find((t) => t.name === 'Casey Example')!;
		Object.assign(casey, { camera: '', sound: '', pro: '', stream: '', photo: 'Trained' });
		for (const s of snap.services)
			for (const [k, v] of Object.entries(s.slots))
				if (v === 'Casey' && k !== 'photo') (s.slots as Record<string, string>)[k] = '';
		await upsertSnapshot(db, snap);
		expect(await emailTeamOf(db, 'Casey', '2026-12-01')).toBe('creative');
		expect(await emailTeamOf(db, 'Sam', '2026-12-01')).toBe('av');
		expect(await emailTeamOf(db, 'Nobody', '2026-12-01')).toBe('av');
	});
});

describe('rebasePictures', () => {
	const pub = 'https://hub.example.test';
	const html = `<img src="${pub}/email/job-sound.png"><a href="${pub}/my">x</a>`;
	it('moves hosted pictures to the page address, never links', () => {
		const out = rebasePictures(html, pub, 'http://127.0.0.1:4173');
		expect(out).toContain('src="http://127.0.0.1:4173/email/job-sound.png"');
		expect(out).toContain(`href="${pub}/my"`);
	});
	it('leaves a sent email (no assets) or a same address alone', () => {
		expect(rebasePictures(html, pub, undefined)).toBe(html);
		expect(rebasePictures(html, pub, pub)).toBe(html);
	});
});
