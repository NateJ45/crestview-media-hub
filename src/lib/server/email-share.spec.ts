// The invite band: in team emails, never in sign-in, enquiry or leaders' alerts; and the frame's
// one label, paired buttons and unlinked footer.
import { describe, expect, it } from 'vitest';
import { readShare, SHARE_DEFAULTS } from '#lib/email-share.js';
import { SAMPLE_KINDS, sampleMail } from './email-samples.js';
import { button, eyebrow, layout } from './email-kit.js';

const ORIGIN = 'https://example.org';
const NEVER = [
	'sign-in',
	'sign-in-child',
	'enquiry',
	'creative-alert',
	'band-alert',
	'leaders',
	'leaders-cant',
	'leader-note'
];

describe('the invite band', () => {
	it('is in every team email and no other', () => {
		for (const kind of SAMPLE_KINDS) {
			const { html, text } = sampleMail(kind, 'sam@example.org', ORIGIN);
			const has = !NEVER.includes(kind);
			expect(html.includes('Share the invite'), kind).toBe(has);
			expect(text!.includes(`${ORIGIN}/try`), kind).toBe(has);
		}
	});

	it('goes when a leader switches it off', () => {
		const m = sampleMail('welcome', 'sam@example.org', ORIGIN, new Date(), undefined, {
			share: null
		});
		expect(m.html).not.toContain('Share the invite');
	});

	it('falls back to the built-in words for blanks', () => {
		expect(readShare({ heading: '  ', on: false })).toEqual({ ...SHARE_DEFAULTS, on: false });
	});
});

describe('the frame', () => {
	const m = layout({
		subject: 's',
		preheader: 'p',
		origin: ORIGIN,
		label: 'Cover',
		blocks: [eyebrow('Cover'), button('Yes', ORIGIN), button('No', ORIGIN, { quiet: true })]
	});

	it('shows the label once', () => {
		expect(m.html.match(/>Cover</g)).toHaveLength(1);
	});

	it('puts two buttons side by side', () => {
		expect(m.html.match(/class="k-bcol/g)).toHaveLength(2);
	});

	it('writes the address as its own quiet link', () => {
		expect(m.html).toContain('href="tel:+15137776555"');
	});
});
