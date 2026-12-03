import { describe, expect, it } from 'vitest';
import { filledOn } from './email-preview-data';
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
