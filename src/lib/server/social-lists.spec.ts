// Social lists over the real migrations: save keeps a draft, publish goes live, archive falls
// back to the built-in, and readers never see a draft. Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SOCIAL_LISTS, defaultItems } from '#lib/social-lists.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	archiveSocialList,
	getSocialDoc,
	getSocialLists,
	publishSocialList,
	saveSocialList,
	unarchiveSocialList
} from './social-lists';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const edited = () => [{ ...defaultItems('reel')[0], text: 'Sam checks the framing' }];

describe('social lists in D1', () => {
	it('reads the defaults before anyone saves', async () => {
		expect(await getSocialLists(db)).toEqual(DEFAULT_SOCIAL_LISTS);
	});

	it('keeps a draft private until it is published', async () => {
		const saved = await saveSocialList(db, 'reel', edited(), 'Clearer words', 'Pat');
		expect(saved.ok).toBe(true);
		expect((await getSocialLists(db)).checklists.reel).toEqual(
			DEFAULT_SOCIAL_LISTS.checklists.reel
		);
		const live = await publishSocialList(db, 'reel', 'Pat', 'Clearer words');
		expect(live.ok).toBe(true);
		expect((await getSocialLists(db)).checklists.reel[0].text).toBe('Sam checks the framing');
	});

	it('publishes an edited format library over the built-in one', async () => {
		const items = [{ ...defaultItems('formats')[0], title: 'Sam photo dump' }];
		expect((await saveSocialList(db, 'formats', items, 'Own words', 'Pat')).ok).toBe(true);
		expect((await getSocialLists(db)).formats).toEqual(DEFAULT_SOCIAL_LISTS.formats);
		await publishSocialList(db, 'formats', 'Pat', 'Own words');
		const { formats } = await getSocialLists(db);
		expect(formats).toHaveLength(1);
		expect(formats[0]).toMatchObject({ id: 'fmt-photo-dump', title: 'Sam photo dump' });
	});

	it('falls back to the built-in list when archived, and returns when brought back', async () => {
		await saveSocialList(db, 'reel', edited(), 'Clearer words', 'Pat');
		await publishSocialList(db, 'reel', 'Pat', 'Clearer words');
		await archiveSocialList(db, 'reel', 'Pat');
		expect((await getSocialLists(db)).checklists.reel).toEqual(
			DEFAULT_SOCIAL_LISTS.checklists.reel
		);
		await unarchiveSocialList(db, 'reel', 'Pat');
		expect((await getSocialDoc(db, 'reel'))?.status).not.toBe('archived');
	});
});
