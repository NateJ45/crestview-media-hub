import { describe, expect, it } from 'vitest';
import { backLink, safeFrom, withFrom } from './back-link.js';

const at = (q: string) => new URL(`https://hub.example/admin/news/x${q}`);

describe('back links', () => {
	it('adds from to a link, keeping its query', () => {
		expect(withFrom('/admin/news/a', '/my/news')).toBe('/admin/news/a?from=%2Fmy%2Fnews');
		expect(withFrom('/admin/x?view=1', '/my')).toBe('/admin/x?view=1&from=%2Fmy');
	});

	it('takes only same-site paths', () => {
		expect(safeFrom(at('?from=%2Fmy%2Fchecklist%3Fs%3D930%23sound'))).toBe(
			'/my/checklist?s=930#sound'
		);
		for (const bad of [
			'',
			'?from=https%3A%2F%2Fevil.example',
			'?from=%2F%2Fevil.example',
			'?from=%2F%5Cevil.example',
			'?from=javascript%3Aalert(1)',
			'?from=my'
		]) {
			expect(safeFrom(at(bad))).toBeNull();
		}
	});

	it('falls back to the list when there is no safe from', () => {
		const list = { href: '/admin/news', label: 'All team news' };
		expect(backLink(at(''), list, 'Back to the news')).toEqual(list);
		expect(backLink(at('?from=%2Fmy%2Fnews'), list, 'Back to the news')).toEqual({
			href: '/my/news',
			label: 'Back to the news'
		});
	});
});
