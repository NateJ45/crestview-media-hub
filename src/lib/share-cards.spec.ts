import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHARE_CARDS, shareCardFor, shareCardForPage, shareCardForUrl } from './share-cards';
import { SHARE_FILES } from './share-cards.files';

const keyFor = (path: string) => shareCardFor(path).key;
const keyForUrl = (url: string) => shareCardForUrl(new URL(url, 'https://hub.example')).key;

describe('share card files', () => {
	it('has a drawn picture for every card, and nothing else', () => {
		expect(Object.keys(SHARE_FILES).sort()).toEqual(Object.keys(SHARE_CARDS).sort());
		for (const [key, served] of Object.entries(SHARE_FILES)) {
			// A relative path with a content hash: no address in it, so a domain move needs nothing.
			expect(served).toMatch(new RegExp(`^/share/${key}\\.(png|jpg)\\?v=[0-9a-f]{10}$`));
			const file = `static${served.split('?')[0]}`;
			expect(existsSync(file), file).toBe(true);
			// Small enough for WhatsApp and the like (about 300 KB is the safe limit).
			expect(statSync(file).size).toBeLessThan(300 * 1024);
		}
	});

	it('gives every card its own words and alt text', () => {
		for (const c of Object.values(SHARE_CARDS)) {
			expect(c.title.length).toBeGreaterThan(0);
			expect(c.title.length).toBeLessThanOrEqual(24);
			expect(c.line.length).toBeLessThanOrEqual(60);
			expect(c.alt).toContain(c.title);
			expect(`${c.title} ${c.line} ${c.eyebrow}`).not.toMatch(/—/);
		}
	});
});

describe('shareCardFor', () => {
	it('picks the public pages by path', () => {
		expect(keyFor('/')).toBe('home');
		expect(keyFor('/watch')).toBe('watch');
		expect(keyFor('/learn/')).toBe('learn');
		expect(keyFor('/try/thanks')).toBe('try');
		expect(keyFor('/creative')).toBe('creative');
		expect(keyFor('/privacy')).toBe('home');
		expect(keyFor('/no-such-page')).toBe('home');
	});

	it('picks the team places, longest prefix first', () => {
		expect(keyFor('/my')).toBe('sundays');
		expect(keyFor('/my/swap')).toBe('sundays');
		expect(keyFor('/my/schedule/next?tab=order')).toBe('this-sunday');
		expect(keyFor('/my/checklist')).toBe('this-sunday');
		expect(keyFor('/my/learn/c/sound/intro')).toBe('academy');
		expect(keyFor('/wiki/some-guide')).toBe('guides');
		expect(keyFor('/my/gear')).toBe('gear');
		expect(keyFor('/my/shoots')).toBe('shoots');
		expect(keyFor('/worship-team/order')).toBe('worship');
		// A prefix only matches whole segments.
		expect(keyFor('/myself')).toBe('home');
	});

	it('picks the coordinator places by their nav group', () => {
		expect(keyFor('/admin')).toBe('admin-today');
		expect(keyFor('/admin/schedule')).toBe('admin-schedule');
		expect(keyFor('/admin/people')).toBe('admin-people');
		expect(keyFor('/admin/pages/home')).toBe('admin-content');
		expect(keyFor('/admin/setup')).toBe('admin-setup');
	});
});

describe('shareCardForUrl', () => {
	it('on sign-in, shows the card of the page the link was for', () => {
		expect(keyForUrl('/sign-in')).toBe('sign-in');
		expect(keyForUrl('/sign-in?next=%2Fmy%2Flearn%2Fpaths')).toBe('academy');
		expect(keyForUrl('/sign-in?next=/admin/schedule?week=2')).toBe('admin-schedule');
		expect(keyForUrl('/sign-in?next=/wiki/a-guide')).toBe('guides');
	});

	it('ignores a next that is not a path on this site', () => {
		expect(keyForUrl('/sign-in?next=https://evil.example/my')).toBe('sign-in');
		expect(keyForUrl('/sign-in?next=//evil.example/my')).toBe('sign-in');
		expect(keyForUrl('/sign-in?next=/sign-in/code')).toBe('sign-in');
	});

	it('uses next only on the sign-in page', () => {
		expect(keyForUrl('/watch?next=/my')).toBe('watch');
	});
});

describe('shareCardForPage', () => {
	const creative = SHARE_CARDS.creative;

	it('uses the library picture card only while the picture is public-ready', () => {
		const ready = { 'creative-hero-kickball': { src: '/media/creative-hero-kickball/1200.jpg' } };
		expect(shareCardForPage(creative, ready).key).toBe('creative');
		// Held back (null), not in the library, or no library data at all: the plain card.
		expect(shareCardForPage(creative, { 'creative-hero-kickball': null }).key).toBe(
			'creative-plain'
		);
		expect(shareCardForPage(creative, {}).key).toBe('creative-plain');
		expect(shareCardForPage(creative, undefined).key).toBe('creative-plain');
	});

	it('leaves cards without a library picture alone', () => {
		expect(shareCardForPage(SHARE_CARDS.watch, undefined).key).toBe('watch');
		expect(shareCardForPage(SHARE_CARDS.academy, {}).key).toBe('academy');
	});

	it('falls back only to a card drawn without the library', () => {
		for (const c of Object.values(SHARE_CARDS) as { media?: string; fallback?: string }[]) {
			if (!c.media) continue;
			const back = (SHARE_CARDS as Record<string, { media?: string }>)[c.fallback ?? ''];
			expect(back).toBeDefined();
			expect(back.media).toBeUndefined();
		}
	});
});
