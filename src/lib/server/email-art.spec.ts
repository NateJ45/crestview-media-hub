import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SKETCHES } from '../sketches';
import { SAMPLE_KINDS, sampleMail } from './email-samples';

const html = (k: (typeof SAMPLE_KINDS)[number]) =>
	sampleMail(k, 'sam@example.org', 'https://hub.example.org').html;

describe('the drawing at the top of an email', () => {
	it('leads every email that has no photo, except the sign-in ones', () => {
		for (const k of SAMPLE_KINDS) {
			const art = [...html(k).matchAll(/\/email\/art-([\w-]+)\.png/g)].map((m) => m[1]);
			const photo = html(k).includes('class="k-hero"');
			expect(art.length, k).toBe(photo || k.startsWith('sign-in') ? 0 : 1);
		}
	});
	it('has a picture for every drawing', () => {
		for (const n of SKETCHES) expect(existsSync(`static/email/art-${n}.png`), n).toBe(true);
	});
	it('gives each kind its own subject', () => {
		expect(html('rota-change')).toContain('art-calendar.png');
		expect(html('welcome')).toContain('art-door.png');
		expect(html('enquiry')).toContain('art-door.png');
		expect(html('leader-note')).toContain('art-bubbles.png');
	});
});
