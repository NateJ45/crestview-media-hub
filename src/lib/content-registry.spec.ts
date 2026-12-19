import { describe, expect, it } from 'vitest';
import { adminPages } from './admin-nav.js';
import { CAPABILITY_NAMES } from './capabilities.js';
import { CONTENT_GROUPS, CONTENT_REGISTRY, contentFor, editLinkFor } from './content-registry.js';

describe('content registry', () => {
	it('has unique ids and a known group on every row', () => {
		const ids = CONTENT_REGISTRY.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
		const groups = CONTENT_GROUPS.map((g) => g.key);
		for (const c of CONTENT_REGISTRY) {
			expect(groups, c.id).toContain(c.group);
			expect(c.name.length, c.id).toBeGreaterThan(0);
			expect(c.hint + c.name, c.id).not.toContain('—');
		}
	});

	// Lists that moved onto the team's own pages (2026-12-19).
	const ON_TEAM_PAGES = [
		'/my/news?manage=1',
		'/my/events?tab=meetings',
		'/my/gear',
		'/my/help?view=manage'
	];

	it('points every row at an admin page, with a capability that exists', () => {
		const hrefs = [...adminPages.map((p) => p.href), ...ON_TEAM_PAGES];
		for (const c of CONTENT_REGISTRY) {
			// A page itself, or somewhere inside one (the document library lives under Guides).
			const inside = hrefs.some(
				(h) => c.href === h || c.href.startsWith(`${h}/`) || c.href.startsWith(`${h}?`)
			);
			expect(inside, `${c.id}: ${c.href}`).toBe(true);
			expect(CAPABILITY_NAMES, c.id).toContain(c.cap);
		}
	});

	it('gives an edit link only to people who may edit', () => {
		expect(editLinkFor('checklists', ['volunteer'])).toBeNull();
		expect(editLinkFor('checklists', ['volunteer', 'coordinator'])).toBe(
			'/admin/wiki?kind=checklists'
		);
		expect(editLinkFor('nothing', ['admin'])).toBeNull();
		expect(editLinkFor('pages', null)).toBeNull();
	});

	it('shows each role only what it may edit', () => {
		const ids = (roles: Parameters<typeof contentFor>[0]) => contentFor(roles).map((c) => c.id);
		expect(ids(['guest', 'worshipLead'])).toEqual(['order', 'guides', 'news']);
		expect(ids(['volunteer'])).toEqual([]);
		expect(ids(['volunteer', 'editor'])).not.toContain('emails');
		expect(ids(['volunteer', 'editor'])).toContain('settings');
		expect(ids(['volunteer', 'coordinator'])).toHaveLength(CONTENT_REGISTRY.length);
	});
});
