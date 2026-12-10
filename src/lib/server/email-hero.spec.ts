import { describe, expect, it } from 'vitest';
import { photos } from '#lib/content/photos.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { builtInHero, emailHero, HERO_LIBRARY } from './email-hero';

const origin = 'https://hub.example.org';

describe('email pictures', () => {
	it('the monthly email leads with its library picture, never the retired visitor photo', () => {
		expect(HERO_LIBRARY.monthly).toBeTruthy();
		expect(HERO_LIBRARY.monthly).not.toBe(photos.visitor.stem);
	});

	it('falls back to a static photo when the library picture is not there', async () => {
		const hero = await emailHero(memoryD1(), origin, 'monthly');
		expect(hero?.src).toBe(`${origin}/photos/${photos.hero.stem}-1200.jpg`);
		expect(hero?.src).not.toContain(photos.visitor.stem);
	});

	it('gives a built-in picture only to the emails that have one', async () => {
		const db = memoryD1();
		expect(await builtInHero(db, origin, 'friday')).not.toBeNull();
		expect(await builtInHero(db, origin, 'news')).toBeNull();
		expect(await builtInHero(db, '', 'monthly')).toBeNull();
	});
});
