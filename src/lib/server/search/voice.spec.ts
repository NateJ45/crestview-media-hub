// The "Speak a search" switch: off by default, one word in search_settings, audited, and
// carried in the search list; and the palette's `now` for each kind of reader.
import { describe, expect, it } from 'vitest';
import { buildSearchIndex, searchNow } from '../search-sources';
import { AS, seedSearch } from './seed.testutil';
import { setVoice, voiceOn } from './voice';

describe('the voice switch', () => {
	it('is off until an admin turns it on, and the list says so', async () => {
		const db = await seedSearch();
		expect(await voiceOn(db)).toBe(false);
		expect((await buildSearchIndex(db, AS.volunteer)).voice).toBe(false);
		await setVoice(db, true, 'Sam');
		expect(await voiceOn(db)).toBe(true);
		expect((await buildSearchIndex(db, AS.volunteer)).voice).toBe(true);
		await setVoice(db, false, 'Sam');
		expect(await voiceOn(db)).toBe(false);
		const audited = await db
			.prepare(`SELECT COUNT(*) AS n FROM audit WHERE action = 'search-voice'`)
			.first<{ n: number }>();
		expect(audited?.n).toBe(2);
	});
});

describe('searchNow', () => {
	it('knows the reader without naming anyone else', async () => {
		const db = await seedSearch();
		expect(await searchNow(db, AS.volunteer)).toMatchObject({
			audience: 'team',
			coordinator: false
		});
		expect(await searchNow(db, AS.coordinator)).toMatchObject({
			audience: 'team',
			coordinator: true
		});
		expect(await searchNow(db, AS.worship)).toEqual({
			audience: 'worship',
			coordinator: false,
			next: null
		});
		expect(await searchNow(db, AS.staff)).toMatchObject({ audience: 'staff', next: null });
		// Only job keys and a date: never a name.
		const now = await searchNow(db, AS.volunteer);
		expect(JSON.stringify(now)).not.toMatch(/Jordan|Sam|Pat/);
	});
});
