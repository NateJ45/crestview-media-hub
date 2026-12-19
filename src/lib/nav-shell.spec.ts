import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	matchesRoute,
	SHELL_ROUTES,
	shellFor,
	shellTemplate,
	shellTitle,
	type PendingVisit
} from './nav-shell.js';

const here = (pathname: string) => ({ origin: 'https://hub.test', pathname });
const visit = (
	pathname: string,
	toId: string | null,
	fromId: string | null = null
): PendingVisit => ({
	to: { url: new URL(pathname, 'https://hub.test'), route: { id: toId } },
	from: { route: { id: fromId } }
});

describe('matchesRoute: the registry patterns', () => {
	it('matches whole paths, one segment per star', () => {
		expect(matchesRoute('/admin', '/admin')).toBe(true);
		expect(matchesRoute('/admin', '/admin/')).toBe(true);
		expect(matchesRoute('/admin', '/admin/people')).toBe(false);
		expect(matchesRoute('/admin/people/*', '/admin/people/Sam')).toBe(true);
		expect(matchesRoute('/admin/people/*', '/admin/people')).toBe(false);
		expect(matchesRoute('/admin/people/*', '/admin/people/Sam/more')).toBe(false);
	});

	it('takes any rest, or none, for a trailing double star', () => {
		expect(matchesRoute('/wiki/**', '/wiki')).toBe(true);
		expect(matchesRoute('/wiki/**', '/wiki/sound/desk')).toBe(true);
		expect(matchesRoute('/wiki/**', '/wikis')).toBe(false);
	});
});

describe('shellTemplate: which skeleton a page loads in', () => {
	it('names the four templates', () => {
		expect(shellTemplate('/admin')).toBe('dash');
		expect(shellTemplate('/my')).toBe('dash');
		expect(shellTemplate('/admin/enquiries')).toBe('list');
		expect(shellTemplate('/my/schedule')).toBe('list');
		expect(shellTemplate('/wiki/sound/desk')).toBe('reading');
		expect(shellTemplate('/my/news/a-story')).toBe('reading');
		expect(shellTemplate('/admin/people/Sam')).toBe('detail');
		expect(shellTemplate('/my/gear/42')).toBe('detail');
	});

	it('lets a named page win over the record route beside it', () => {
		expect(shellTemplate('/admin/people/team')).toBe('list');
		expect(shellTemplate('/admin/people/roles')).toBe('list');
		expect(shellTemplate('/wiki/library')).toBe('list');
		expect(shellTemplate('/my/social/playbook')).toBe('reading');
	});

	it('gives an unknown page the plain one', () => {
		expect(shellTemplate('/my/settings')).toBe('plain');
		expect(shellTemplate('/admin/something-new')).toBe('plain');
	});

	it('never draws one for editors and print sheets', () => {
		expect(shellTemplate('/admin/wiki/12')).toBe('none');
		expect(shellTemplate('/admin/pages/home')).toBe('none');
		expect(shellTemplate('/admin/gear/plans/3/sheet')).toBe('none');
	});

	it('lists every pattern once and only for pages that exist', () => {
		const seen = new Set<string>();
		const routes = pagesUnder('src/routes');
		for (const [pattern] of SHELL_ROUTES) {
			expect(seen.has(pattern), pattern).toBe(false);
			seen.add(pattern);
			expect(
				routes.some((r) => matchesRoute(pattern, r)),
				`${pattern} matches no page`
			).toBe(true);
		}
	});
});

describe('shellTitle: the header is the pressed item', () => {
	it('uses a leader page title, which its header will say', () => {
		expect(shellTitle('/admin')).toBe('Needs you');
		expect(shellTitle('/admin/creative/people')).toBe('Creative rota');
	});

	it('uses a nav item label on the team and worship side', () => {
		expect(shellTitle('/my')).toBe('My Schedule');
		expect(shellTitle('/my/schedule/next')).toBe('Services');
		expect(shellTitle('/worship-team/news')).toBe('News');
	});

	it('is null for a record or sub-page with no item of its own', () => {
		expect(shellTitle('/admin/people/Sam')).toBeNull();
		expect(shellTitle('/my/swap')).toBeNull();
	});
});

describe('shellFor: when a visit gets a shell', () => {
	it('draws one for a visit to another hub page', () => {
		expect(
			shellFor(here('/my'), visit('/my/schedule', '/(team)/my/schedule', '/(team)/my'))
		).toEqual({
			template: 'list',
			title: null,
			path: '/my/schedule'
		});
		// Across workspaces too: the frame waits, the page answers.
		expect(shellFor(here('/my'), visit('/admin', '/(admin)/admin'))?.template).toBe('dash');
	});

	it('draws none with no visit, a query-only change or a hop between records', () => {
		expect(shellFor(here('/my'), null)).toBeNull();
		expect(shellFor(here('/my'), { to: null, from: null })).toBeNull();
		expect(shellFor(here('/admin/training'), visit('/admin/training?view=board', 'x'))).toBeNull();
		const person = '/(admin)/admin/people/[name]';
		expect(
			shellFor(here('/admin/people/Sam'), visit('/admin/people/Pat', person, person))
		).toBeNull();
	});

	it('draws none off the hub or for a none route', () => {
		expect(shellFor(here('/my'), visit('/av', '/(site)/av'))).toBeNull();
		expect(shellFor(here('/my'), visit('/sign-in', '/sign-in'))).toBeNull();
		expect(
			shellFor(here('/my'), {
				to: { url: new URL('https://elsewhere.test/my'), route: { id: null } },
				from: null
			})
		).toBeNull();
		expect(
			shellFor(here('/admin/wiki'), visit('/admin/wiki/9', '/(admin)/admin/wiki/[id]'))
		).toBeNull();
	});
});

/** Every page path under src/routes, with groups dropped and params as one segment. */
function pagesUnder(root: string): string[] {
	const out: string[] = [];
	const walk = (dir: string, parts: string[]) => {
		for (const name of readdirSync(dir)) {
			const full = join(dir, name);
			if (statSync(full).isDirectory()) {
				const seg = /^\(.*\)$/.test(name) ? [] : [name.replace(/^\[\[?\.{0,3}(.+?)\]?\]$/, ':$1')];
				walk(full, [...parts, ...seg]);
			} else if (name === '+page.svelte') out.push('/' + parts.join('/'));
		}
	};
	walk(root, []);
	return out;
}
