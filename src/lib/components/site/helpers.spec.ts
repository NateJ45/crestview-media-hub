import { describe, expect, it } from 'vitest';
import { pageDocks } from '#lib/content/hub.js';
import {
	currentSection,
	dockOwner,
	editSlugFor,
	formUnderDock,
	isCurrent,
	isPublicRoute,
	jobFromHref,
	nextCorners,
	pagePath,
	shouldOpenTry,
	sundayFromHref,
	tryReceipt,
	goneTo,
	andList
} from './helpers.js';

const click = (over = {}) => ({
	button: 0,
	metaKey: false,
	ctrlKey: false,
	shiftKey: false,
	altKey: false,
	defaultPrevented: false,
	...over
});
const link = (attrs: Record<string, string>) => ({ getAttribute: (n: string) => attrs[n] ?? null });

describe('shouldOpenTry', () => {
	it('opens for a plain click on /try and /try?job=', () => {
		expect(shouldOpenTry(click(), link({ href: '/try' }), '/jobs')).toBe(true);
		expect(shouldOpenTry(click(), link({ href: '/try?job=sound' }), '/')).toBe(true);
	});
	it('leaves modified, middle and prevented clicks alone', () => {
		expect(shouldOpenTry(click({ ctrlKey: true }), link({ href: '/try' }), '/')).toBe(false);
		expect(shouldOpenTry(click({ metaKey: true }), link({ href: '/try' }), '/')).toBe(false);
		expect(shouldOpenTry(click({ shiftKey: true }), link({ href: '/try' }), '/')).toBe(false);
		expect(shouldOpenTry(click({ button: 1 }), link({ href: '/try' }), '/')).toBe(false);
		expect(shouldOpenTry(click({ defaultPrevented: true }), link({ href: '/try' }), '/')).toBe(
			false
		);
	});
	it('ignores other links, new-tab links and the /try pages themselves', () => {
		expect(shouldOpenTry(click(), link({ href: '/try/thanks' }), '/')).toBe(false);
		expect(shouldOpenTry(click(), link({ href: '/trying' }), '/')).toBe(false);
		expect(shouldOpenTry(click(), link({ href: '/try', target: '_blank' }), '/')).toBe(false);
		expect(shouldOpenTry(click(), link({ href: '/try' }), '/try')).toBe(false);
		expect(shouldOpenTry(click(), link({ href: '/try' }), '/try/thanks')).toBe(false);
	});
});

describe('jobFromHref', () => {
	it('reads a known job and falls back to any', () => {
		expect(jobFromHref('/try?job=cam')).toBe('cam');
		expect(jobFromHref('/try?job=nonsense')).toBe('any');
		expect(jobFromHref('/try')).toBe('any');
		expect(jobFromHref(null)).toBe('any');
	});
});

describe('nextCorners', () => {
	it('stays plain near the top', () => {
		expect(nextCorners('pills', 300, 50)).toBe('top');
	});
	it('hides going down and returns as pills going up', () => {
		expect(nextCorners('top', 70, 120)).toBe('hidden');
		expect(nextCorners('hidden', 400, 380)).toBe('pills');
		expect(nextCorners('pills', 380, 420)).toBe('hidden');
	});
	it('ignores small wobbles', () => {
		expect(nextCorners('pills', 400, 402)).toBe('pills');
		expect(nextCorners('hidden', 400, 398)).toBe('hidden');
	});
});

describe('isCurrent', () => {
	it('matches home exactly and others by subtree', () => {
		expect(isCurrent('/', '/')).toBe(true);
		expect(isCurrent('/jobs', '/')).toBe(false);
		expect(isCurrent('/jobs/sound', '/jobs')).toBe(true);
		expect(isCurrent('/jobsy', '/jobs')).toBe(false);
	});
});

describe('currentSection', () => {
	const at = (jobs: number, sunday: number, join: number) =>
		currentSection(
			[
				{ id: 'jobs', top: jobs },
				{ id: 'sunday', top: sunday },
				{ id: 'join', top: join }
			],
			1000
		);

	it('is empty above the first section, then follows the last one past 40% down', () => {
		expect(at(900, 1900, 2900)).toBe('');
		expect(at(400, 1400, 2400)).toBe('jobs');
		expect(at(-800, 200, 1200)).toBe('sunday');
		expect(at(-3000, -2000, -100)).toBe('join');
	});

	it('is empty when the page has none of the sections', () => {
		expect(currentSection([], 1000)).toBe('');
	});
});

describe('dockOwner (the AV Team page)', () => {
	const AV = pageDocks['/av'].owner;
	it('gives the voices to Sunday and the open roles to Join, so only one item is marked', () => {
		expect(dockOwner('roles', AV)).toBe('join');
		expect(dockOwner('team', AV)).toBe('sunday');
		expect(dockOwner('questions', AV)).toBe('join');
		expect(dockOwner('why', AV)).toBe('');
		expect(dockOwner('jobs', AV)).toBe('jobs');
		expect(dockOwner('', AV)).toBe('');
	});
	it('marks Join, not Sunday, while the questions and the open roles are in view', () => {
		const ids = ['why', 'jobs', 'sunday', 'team', 'questions', 'roles', 'join'];
		const at = (here: string) => ids.map((id, i) => ({ id, top: (i - ids.indexOf(here)) * 400 }));
		expect(dockOwner(currentSection(at('questions'), 1000), AV)).toBe('join');
		expect(dockOwner(currentSection(at('roles'), 1000), AV)).toBe('join');
		expect(dockOwner(currentSection(at('sunday'), 1000), AV)).toBe('sunday');
	});
});

describe('editSlugFor', () => {
	it('knows the five editable public pages and nothing else', () => {
		expect(editSlugFor('/')).toBe('home');
		expect(editSlugFor('/creative/')).toBe('creative');
		expect(editSlugFor('/try/thanks')).toBeNull();
		expect(editSlugFor('/sign-in')).toBeNull();
	});
	it('agrees with the page registry', async () => {
		const { PAGE_INFO } = await import('#lib/content/pages/index.js');
		for (const p of PAGE_INFO) expect(editSlugFor(p.path), p.path).toBe(p.slug);
	});
});

describe('sundayFromHref', () => {
	it('reads a Sunday from a /try link, and nothing else', () => {
		expect(sundayFromHref('/try?sunday=2026-12-13')).toBe('2026-12-13');
		expect(sundayFromHref('/try?sunday=2026-12-12')).toBeNull();
		expect(sundayFromHref('/try?sunday=soon')).toBeNull();
		expect(sundayFromHref('/try')).toBeNull();
		expect(sundayFromHref(null)).toBeNull();
	});
});

describe('andList', () => {
	it('joins names the way the hub says them', () => {
		expect(andList([])).toBe('');
		expect(andList(['Pat'])).toBe('Pat');
		expect(andList(['Pat', 'Sam'])).toBe('Pat and Sam');
		expect(andList(['Pat', 'Sam', 'Lee'])).toBe('Pat, Sam and Lee');
	});
});

describe('goneTo', () => {
	const leaders = { av: ['Pat', 'Sam', 'Lee'], creative: ['Casey', 'Lee'], worship: ['Robin'] };
	it("names the one team's leaders", () => {
		expect(goneTo('sound,cam', leaders)).toBe('It has gone to Pat, Sam and Lee.');
		expect(goneTo('photo', leaders)).toBe('It has gone to Casey and Lee.');
		expect(goneTo('choir', leaders)).toBe('It has gone to Robin.');
	});
	it('names nobody when more than one list hears about it', () => {
		expect(goneTo('sound,photo', leaders)).toBe(
			'It has gone to the leaders of each team you chose.'
		);
		expect(goneTo('any', leaders)).toBe('It has gone to the team leaders.');
		expect(goneTo('sound', { ...leaders, av: [] })).toBe('It has gone to the team leaders.');
	});
});

describe('tryReceipt', () => {
	it('says the job and the Sunday that were asked for', () => {
		expect(tryReceipt('cam', '2026-12-13')).toEqual([
			{ label: 'Job', value: 'Camera' },
			{ label: 'Sunday', value: 'Sunday, December 13' }
		]);
	});
	it('says "Any Sunday" with no Sunday, or one that is not a real Sunday', () => {
		expect(tryReceipt('any', null)?.[1].value).toBe('Any Sunday');
		expect(tryReceipt('sound', '2026-12-12')?.[1].value).toBe('Any Sunday');
		expect(tryReceipt('sound', '<b>soon</b>')?.[1].value).toBe('Any Sunday');
	});
	it('lists several jobs in form order, made-up ones left out', () => {
		expect(tryReceipt('cam,sound,banjo', null)?.[0]).toEqual({
			label: 'Jobs',
			value: 'Sound and Camera'
		});
		expect(tryReceipt('photo,pp,video', null)?.[0].value).toBe('ProPresenter, Photos and Video');
	});
	it('draws nothing for no job or a made-up one', () => {
		expect(tryReceipt(null, null)).toBeNull();
		expect(tryReceipt('', '2026-12-13')).toBeNull();
		expect(tryReceipt('banjo', '2026-12-13')).toBeNull();
	});
});

describe('isPublicRoute', () => {
	it('is true for the public group only', () => {
		expect(isPublicRoute('/(public)')).toBe(true);
		expect(isPublicRoute('/(public)/watch')).toBe(true);
		expect(isPublicRoute('/(public)/sign-in')).toBe(true);
		expect(isPublicRoute('/(team)/my')).toBe(false);
		expect(isPublicRoute('/(admin)/admin')).toBe(false);
		expect(isPublicRoute('/(publicity)/x')).toBe(false);
		expect(isPublicRoute(null)).toBe(false);
		expect(isPublicRoute(undefined)).toBe(false);
	});
});

describe('the Dock on a page', () => {
	it('goes by the page a preview is drawing, with no trailing slash', () => {
		expect(pagePath('/')).toBe('/');
		expect(pagePath('/av/')).toBe('/av');
		expect(pagePath('/preview/home')).toBe('/');
		expect(pagePath('/preview/creative')).toBe('/creative');
		expect(pagePath('/sign-in/code')).toBe('/sign-in/code');
	});

	it('makes way for the sign-up form only while the form is under it', () => {
		const bar = 740;
		expect(formUnderDock({ top: 300, bottom: 1400 }, bar)).toBe(true);
		// Not reached yet, and already past.
		expect(formUnderDock({ top: 741, bottom: 1900 }, bar)).toBe(false);
		expect(formUnderDock({ top: -900, bottom: 739 }, bar)).toBe(false);
		// No form on the page, or one that is not drawn.
		expect(formUnderDock(null, bar)).toBe(false);
		expect(formUnderDock({ top: 0, bottom: 0 }, bar)).toBe(false);
	});
});
