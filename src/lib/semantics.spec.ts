import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { adminGroupsAll, adminPages } from './admin-nav.js';
import { EXTRA_ICONS } from './icon-paths.js';
import { GROUP_SEM, HUES, SEMANTICS, sem, semKeyForPath, semKeyNear } from './semantics.js';
import { teamWorkspace, worshipWorkspace } from './team.js';

const css = readFileSync('src/app.css', 'utf8');
const icons = readFileSync('src/lib/components/Icon.svelte', 'utf8');

describe('semantics', () => {
	it('gives every entry a drawn icon, a hue with tokens and a word', () => {
		for (const [key, e] of Object.entries(SEMANTICS)) {
			expect(e.label.length, key).toBeGreaterThan(0);
			expect(HUES, key).toContain(e.hue);
			const drawn = e.icon in EXTRA_ICONS || icons.includes(`name === '${e.icon}'`);
			expect(drawn, `${key}: no drawing for ${e.icon}`).toBe(true);
		}
		for (const hue of HUES) expect(css, hue).toContain(`[data-hue='${hue}']`);
	});

	it('maps every nav destination, tab and leader page', () => {
		for (const p of adminPages) expect(semKeyForPath(p.href), p.href).not.toBeNull();
		for (const g of adminGroupsAll) expect(SEMANTICS[GROUP_SEM[g.key]]).toBeDefined();
		for (const i of [...teamWorkspace, ...worshipWorkspace]) {
			expect(semKeyForPath(i.href), i.href).not.toBeNull();
		}
	});

	it('reads a path without its query or trailing slash, and never guesses', () => {
		expect(semKeyForPath('/my/shoots?tab=mine')).toBe('shoots');
		expect(semKeyForPath('/admin/')).toBe('today');
		expect(semKeyForPath('/admin/people/Pat')).toBeNull();
	});

	it('gives a page header its own tile, else that of the nearest page above it', () => {
		expect(semKeyNear('/my/gear/upkeep')).toBe('gear-upkeep');
		expect(semKeyNear('/admin/people/Pat')).toBe('people');
		expect(semKeyNear('/admin/gear/plans/seed-1/sheet?x=1')).toBe('gear');
		expect(semKeyNear('/my/cant-make-it')).toBe('my-sundays');
		expect(semKeyNear('/somewhere/else')).toBeNull();
	});

	it('falls back for a kind nobody has mapped', () => {
		expect(sem('fy-something-new')).toBe(SEMANTICS.fallback);
	});

	it('keeps "Not yet" neutral, never a state colour', () => {
		expect(SEMANTICS['state-not-yet'].hue).toBe('neutral');
		// "Learning" is the learning hue everywhere, never a warning (wave 2.4).
		expect(SEMANTICS['state-learning'].hue).toBe(SEMANTICS.learning.hue);
		expect(SEMANTICS['state-learning'].hue).not.toBe('warn');
	});

	it('keeps red for the no only, and every waiting-like state calm', () => {
		const states = Object.entries(SEMANTICS).filter(([k]) => k.startsWith('state-'));
		for (const [k, e] of states) {
			const bad = 'bad' in e && e.bad === true;
			expect(bad, k).toBe(k === 'state-cant');
		}
		for (const k of [
			'state-not-yet',
			'state-waiting',
			'state-needs-details',
			'state-needs-release'
		]) {
			expect(SEMANTICS[k as keyof typeof SEMANTICS].hue, k).toBe('neutral');
		}
		expect(SEMANTICS['state-not-yet'].icon).toBe('circle-dashed');
		expect(SEMANTICS['state-on-phone'].label).toBe('Saved on this phone');
		expect(SEMANTICS['state-unpublished'].label).toBe('Changes not published');
		expect(SEMANTICS['state-owner-only'].label).toBe('Only you can change this');
	});
});

describe('waiting is never amber (M23)', () => {
	it('draws the waiting states neutral, and keeps them out of the warning hue', () => {
		for (const key of [
			'state-draft-to-check',
			'state-needs-release',
			'state-needs-day',
			'state-needs-buddy',
			'state-needs-details',
			'state-not-yet',
			'state-waiting'
		]) {
			expect(sem(key).hue, key).toBe('neutral');
		}
	});

	it('maps every content state to a key with a glyph (M24)', async () => {
		const { CONTENT_STATE } = await import('./semantics.js');
		for (const key of Object.values(CONTENT_STATE)) {
			expect(SEMANTICS[key], key).toBeDefined();
		}
	});
});
