// Website and words: the pure rules (who has which part, how Everything replaces four registry rows
// with one row each, the social lists' four headings, the Show menu's counts, and Search and
// Status over every row). Placeholder content only.
import { describe, expect, it } from 'vitest';
import { narrow } from './content-list.js';
import {
	expandGroups,
	jobWordRow,
	kindGroups,
	listWordRow,
	pageWordRow,
	showOptions,
	wordsParts,
	type ShownRow,
	type WordRow
} from './website-words.js';

const reg = (id: string, name: string): ShownRow => ({
	id,
	name,
	hint: '',
	href: `/x/${id}`,
	by: null,
	at: null,
	rowState: null
});
const groups = [
	{
		key: 'public',
		label: 'Public site',
		rows: [reg('pages', 'Public pages'), reg('media', 'Pictures'), reg('jobs', 'Job wording')]
	},
	{
		key: 'team',
		label: 'Team',
		rows: [reg('social', 'Social lists'), reg('brand', 'Brand kit'), reg('news', 'Team news')]
	}
];
const page = (slug: string, over = {}) =>
	pageWordRow({
		slug,
		label: slug,
		path: `/${slug}`,
		status: 'published',
		editedBy: 'Sam',
		editedAt: '2026-12-01T10:00:00Z',
		hasChanges: false,
		scheduledWhen: null,
		...over
	});
const social = (key: string, doc: Parameters<typeof listWordRow>[2] = null): WordRow =>
	listWordRow('social', { key, title: key, hint: 'A list.', where: 'The desk.' }, doc, `/s/${key}`);
const words: WordRow[] = [
	page('home'),
	page('learn', { status: 'draft' }),
	jobWordRow({ key: 'sound', name: 'Sound', state: 'live', editedBy: null, editedAt: null }),
	social('reel'),
	social('hooks', {
		published: true,
		hasChanges: true,
		updatedBy: 'Pat',
		updatedAt: '2026-12-02T10:00:00Z'
	}),
	social('youth-check'),
	listWordRow('brand', { key: 'logos', title: 'Logos', hint: '', where: '' }, null, '/b/logos')
];

describe('wordsParts', () => {
	it('gives each part the capability of the page it came from', () => {
		expect(wordsParts(['volunteer', 'editor'], true)).toEqual({
			pages: true,
			jobs: true,
			social: false,
			youth: false,
			brand: false
		});
		expect(wordsParts(['guest', 'youth:lead'], true).youth).toBe(true);
		expect(wordsParts(['guest', 'youth:lead'], false).youth).toBe(false);
		expect(wordsParts(['volunteer', 'creative:lead'], true)).toMatchObject({
			social: true,
			brand: true,
			youth: false
		});
		for (const r of ['volunteer', 'pastor', 'viewer'] as const)
			expect(Object.values(wordsParts(['guest', r], true)).some(Boolean)).toBe(false);
	});
});

describe('expandGroups', () => {
	const out = expandGroups(groups, words);
	const ids = (key: string) => out.find((g) => g.key === key)!.rows.map((r) => r.id);
	it('swaps each of the four rows for its own rows, in place', () => {
		expect(ids('public')).toEqual(['page-home', 'page-learn', 'media', 'job-sound']);
		expect(ids('team')).toEqual([
			'social-reel',
			'social-hooks',
			'social-youth-check',
			'brand-logos',
			'news'
		]);
	});
	it('puts a part the registry does not show into its group, made if missing', () => {
		const only = expandGroups([], [social('youth-check')]);
		expect(only).toHaveLength(1);
		expect(only[0]).toMatchObject({ key: 'team', label: 'Team' });
	});
	it('keeps the old words on each chip and the editors state for Status', () => {
		const get = (id: string) => out.flatMap((g) => g.rows).find((r) => r.id === id)!;
		expect(get('page-home')).toMatchObject({ chip: { label: 'Published' }, rowState: 'live' });
		expect(get('page-learn')).toMatchObject({ chip: { label: 'Draft' }, rowState: 'draft' });
		expect(get('social-hooks')).toMatchObject({
			chip: { label: 'Changes not live' },
			rowState: 'changes'
		});
		expect(get('social-reel')).toMatchObject({ chip: { label: 'Built-in' }, rowState: null });
	});
	it('Search and Status work over every row', () => {
		expect(narrow(out, 'sound', '').flatMap((g) => g.rows.map((r) => r.id))).toEqual(['job-sound']);
		expect(narrow(out, '', 'changes').flatMap((g) => g.rows.map((r) => r.id))).toEqual([
			'social-hooks'
		]);
		expect(narrow(out, '', 'live').flatMap((g) => g.rows.map((r) => r.id))).toEqual([
			'page-home',
			'job-sound'
		]);
	});
});

describe('kindGroups and showOptions', () => {
	it('draws the social lists under their four headings, and a list added later under More', () => {
		const g = kindGroups('social', [...words, social('newcomer')]);
		expect(g.map((x) => x.label)).toEqual([
			'Checklists before posting',
			'Words to borrow',
			'Youth account',
			'More lists'
		]);
	});
	it('counts each view and leaves out one with nothing', () => {
		const everything = expandGroups(groups, words);
		const o = showOptions(everything, words);
		expect(o.map((x) => x.value)).toEqual([
			'all',
			'pages',
			'jobs',
			'social',
			'brand',
			'public',
			'team'
		]);
		expect(o.find((x) => x.value === 'pages')?.count).toBe(2);
		expect(o.find((x) => x.value === 'all')?.count).toBe(9);
	});
});
