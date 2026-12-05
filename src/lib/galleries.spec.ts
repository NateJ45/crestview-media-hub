import { describe, expect, it } from 'vitest';
import {
	audienceWords,
	checkGalleryFields,
	downloadName,
	mayViewGallery,
	teamsFromJson,
	teamsOf,
	teamsToJson
} from './galleries';

const g = (o: Partial<Parameters<typeof mayViewGallery>[1]> = {}) => ({
	status: 'active' as const,
	shareStaff: false,
	teams: [] as ('av' | 'creative' | 'youth' | 'worship')[],
	...o
});

describe('who sees a gallery', () => {
	it('leaders see every gallery, put away or not, shared or not', () => {
		for (const role of ['coordinator', 'admin', 'creative:lead'] as const) {
			expect(mayViewGallery([role], g())).toBe(true);
			expect(mayViewGallery([role], g({ status: 'archived' }))).toBe(true);
		}
	});

	it('church staff see only what is shared with staff', () => {
		expect(mayViewGallery(['viewer'], g())).toBe(false);
		expect(mayViewGallery(['viewer'], g({ shareStaff: true }))).toBe(true);
		expect(mayViewGallery(['viewer'], g({ teams: ['creative'] }))).toBe(false);
	});

	it('a team member sees what is shared with their team, at either level', () => {
		expect(mayViewGallery(['creative:member'], g({ teams: ['creative'] }))).toBe(true);
		expect(mayViewGallery(['worship:lead'], g({ teams: ['worship', 'av'] }))).toBe(true);
		expect(mayViewGallery(['creative:member'], g({ teams: ['worship'] }))).toBe(false);
		expect(mayViewGallery(['av:member'], g({ shareStaff: true }))).toBe(false);
	});

	it('nobody but a leader sees a put-away gallery', () => {
		const a = g({ status: 'archived', shareStaff: true, teams: ['creative', 'av'] });
		expect(mayViewGallery(['viewer'], a)).toBe(false);
		expect(mayViewGallery(['creative:member'], a)).toBe(false);
	});

	it('a plain volunteer with no team sees nothing shared with a team', () => {
		expect(mayViewGallery(['volunteer'], g({ teams: ['av', 'creative'] }))).toBe(false);
		expect(teamsOf(['volunteer'])).toEqual([]);
	});
});

describe('gallery fields', () => {
	it('needs a name and trims whitespace', () => {
		expect(checkGalleryFields({ title: '   ', note: '' }).ok).toBe(false);
		const c = checkGalleryFields({
			title: '  Easter   2026 ',
			note: ' a  note ',
			shareStaff: 'on'
		});
		expect(c).toMatchObject({ ok: true, title: 'Easter 2026', note: 'a note', shareStaff: true });
	});
	it('keeps only known teams, in order', () => {
		const c = checkGalleryFields({ title: 'X', note: '', teams: ['worship', 'nope', 'av'] });
		expect(c.ok && c.teams).toEqual(['av', 'worship']);
		expect(teamsFromJson(teamsToJson(['youth', 'x', 'creative']))).toEqual(['creative']);
		expect(teamsFromJson('not json')).toEqual([]);
	});
	it('refuses a name or note that is too long', () => {
		expect(checkGalleryFields({ title: 'a'.repeat(81), note: '' }).ok).toBe(false);
		expect(checkGalleryFields({ title: 'a', note: 'b'.repeat(301) }).ok).toBe(false);
	});
});

describe('words and names', () => {
	it('says who it is shared with in plain words', () => {
		expect(audienceWords({ shareStaff: false, teams: [] })).toBe('Only leaders');
		expect(audienceWords({ shareStaff: true, teams: ['creative'] })).toBe('Church staff, Creative');
	});
	it('names downloads from the gallery, never from a picture description', () => {
		expect(downloadName('Easter 2026!', 3)).toBe('easter-2026-03.jpg');
		expect(downloadName('', 12, 'png')).toBe('gallery-12.png');
	});
});
