import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	CARD_VT,
	cardOpens,
	BUILD_DATA_AT,
	BUILD_MS,
	BUILD_PAGES,
	BUILD_SEEN,
	buildFor,
	buildPath,
	DUR,
	EASE_OUT,
	expand,
	glideFrom,
	isPublicPath,
	morphsTo,
	navDirection,
	navKind,
	prefersReducedMotion,
	sameBox,
	ripple,
	publicVt,
	vtName
} from './motion.js';

describe('vtName', () => {
	it('makes a safe, unique-per-id name', () => {
		expect(vtName('sunday', '2026-11-29')).toBe('sunday-2026-11-29');
		expect(vtName('Job Card', 'Pro Presenter!')).toBe('job-card-pro-presenter');
	});
	it('never starts with a digit', () => {
		expect(vtName(42, 'x')).toBe('n42-x');
	});
});

describe('navDirection', () => {
	it('goes back only on a backwards history step', () => {
		expect(navDirection('popstate', -1)).toBe('back');
		expect(navDirection('popstate', 1)).toBe('forward');
		expect(navDirection('link', undefined)).toBe('forward');
	});
});

describe('navKind', () => {
	it('slides between pages and cross-fades a view tab on the same page', () => {
		expect(navKind('/my', '/my/news', 'link', undefined, false)).toBe('forward');
		expect(navKind('/my/news', '/my', 'popstate', -1, false)).toBe('back');
		expect(navKind('/my/shoots', '/my/shoots', 'link', undefined, true)).toBe('tab');
	});

	it('gives no page transition to a change of conversation inside Chat', () => {
		expect(
			navKind('/my/chat/r/team%3Aav', '/my/chat/r/leaders', 'link', undefined, false)
		).toBeNull();
		expect(navKind('/my/chat', '/my/chat/r/leaders', 'link', undefined, false)).toBeNull();
		expect(navKind('/my/chat/r/leaders', '/my/chat/dm', 'popstate', -1, false)).toBeNull();
		// Into and out of Chat is still a change of page.
		expect(navKind('/my', '/my/chat', 'link', undefined, false)).toBe('forward');
		expect(navKind('/my/chat/r/leaders', '/my/chatter', 'link', undefined, false)).toBe('forward');
	});
	it('leaves other same-page changes alone (filters, form re-renders)', () => {
		expect(navKind('/admin/people', '/admin/people', 'goto', undefined, false)).toBeNull();
	});
});

describe('dashboards build in', () => {
	const fresh = { seen: false, reduced: false, tab: false };
	it('builds in only the two dashboards, trailing slash or not', () => {
		expect(buildPath('/my')).toBe('/my');
		expect(buildPath('/admin/report/')).toBe('/admin/report');
		expect(buildPath('/admin')).toBeNull();
		expect(buildPath('/my/learn')).toBeNull();
		expect(buildFor('/admin/people', fresh)).toBeNull();
	});
	it('builds in on the first visit only', () => {
		expect(buildFor('/my', fresh)).toBe('in');
		expect(buildFor('/my', { ...fresh, seen: true })).toBe('still');
	});
	// app.html marks these before the scripts start. A page that does not call `dashBuild()` never
	// clears the mark, and every chart and figure after it stands still for the rest of the visit.
	it('clears the mark on every page that gets it', () => {
		const calls: Record<string, string> = {
			'/my': 'src/routes/(team)/my/+page.svelte',
			'/admin/report': 'src/lib/components/reports/ReportView.svelte'
		};
		expect(Object.keys(calls)).toEqual([...BUILD_PAGES]);
		for (const file of Object.values(calls))
			expect(readFileSync(file, 'utf8'), file).toContain('\tdashBuild();');
	});
	it('never on a view tab change or under reduced motion', () => {
		expect(buildFor('/admin/report', { ...fresh, tab: true })).toBe('still');
		expect(buildFor('/my', { ...fresh, reduced: true })).toBe('still');
	});
	it('keeps app.html and app.css in step with motion.ts', () => {
		const html = readFileSync('src/app.html', 'utf8');
		const list = /\[('\/[^\]]*)\]\.indexOf\(path\)/.exec(html)?.[1];
		expect(list?.split(', ').map((p) => p.replace(/'/g, ''))).toEqual([...BUILD_PAGES]);
		expect(html).toContain(`'${BUILD_SEEN}' + path`);
		expect(html).toContain(`}, ${BUILD_MS});`);
		const css = readFileSync('src/app.css', 'utf8');
		expect(Number(/--build-data: (\d+)ms/.exec(css)?.[1])).toBe(BUILD_DATA_AT);
	});
});

describe('motion tokens', () => {
	const css = readFileSync('src/app.css', 'utf8');
	it('matches the script durations to app.css', () => {
		const token = (name: string) => Number(new RegExp(`${name}: (\\d+)ms`).exec(css)?.[1]);
		expect(token('--dur-1')).toBe(DUR.press);
		expect(token('--dur-swap')).toBe(DUR.swap);
		expect(token('--dur-move')).toBe(DUR.move);
		expect(token('--dur-3')).toBe(DUR.sheet);
		expect(token('--dur-count')).toBe(DUR.count);
		expect(css).toContain(`--ease-out: ${EASE_OUT}`);
	});
});

describe('prefersReducedMotion', () => {
	it('is false where matchMedia does not exist (server)', () => {
		expect(prefersReducedMotion()).toBe(false);
	});
});

describe('expand', () => {
	afterEach(() => vi.unstubAllGlobals());
	const box = {
		height: '40px',
		paddingTop: '8px',
		paddingBottom: '8px',
		marginTop: '0px',
		marginBottom: '12px',
		borderTopWidth: '1px',
		borderBottomWidth: '1px'
	};
	it('grows the height, padding and margin from nothing while it fades in', () => {
		vi.stubGlobal('getComputedStyle', () => box);
		const t = expand({} as Element);
		expect(t.duration).toBe(DUR.move);
		expect(t.css?.(0, 1)).toContain('height: 0px');
		expect(t.css?.(0, 1)).toContain('opacity: 0');
		const done = t.css?.(1, 0) ?? '';
		expect(done).toContain('height: 40px');
		expect(done).toContain('margin-bottom: 12px');
		expect(done).toContain('opacity: 1');
	});
	it('only fades under reduced motion: nothing travels', () => {
		vi.stubGlobal('getComputedStyle', () => box);
		vi.stubGlobal('matchMedia', () => ({ matches: true }));
		const t = expand({} as Element);
		expect(t.css?.(0.5, 0.5) ?? '').not.toContain('height');
	});
});

describe('publicVt', () => {
	it('frames a change between two public pages', () => {
		expect(publicVt('/', '/creative')).toBe('frame');
		expect(publicVt('/learn', '/')).toBe('frame');
		expect(publicVt('/', '/av')).toBe('frame');
		expect(publicVt('/av', '/worship')).toBe('frame');
	});
	it('knows every public page, so the three teams move alike', () => {
		// Answers to an email's button and signing out are not places anybody walks between.
		const apart = /^\/(go|gs|sign-out|preview)(\/|$)/;
		const pages = Object.keys(import.meta.glob('/src/routes/\\(public\\)/**/+page.svelte')).map(
			(f) => f.replace('/src/routes/(public)', '').replace('/+page.svelte', '') || '/'
		);
		expect(pages).toContain('/worship');
		expect(pages.filter((p) => !isPublicPath(p) && !apart.test(p))).toEqual([]);
	});
	it('gives sign in its own sheet, in and out', () => {
		expect(publicVt('/', '/sign-in')).toBe('sheet-in');
		expect(publicVt('/sign-in', '/watch')).toBe('sheet-out');
	});
	it('leaves the steps inside sign in and the signed-in areas alone', () => {
		expect(publicVt('/sign-in', '/sign-in/code')).toBeNull();
		expect(publicVt('/sign-in', '/my')).toBeNull();
		expect(publicVt('/my', '/admin')).toBeNull();
	});
});

describe('morphsTo', () => {
	const o = 'https://hub.test';
	const u = (p: string) => new URL(p, o);
	it('carries a link to another public page', () => {
		expect(morphsTo('/', u('/creative'), o)).toBe(true);
		expect(morphsTo('/creative', u('/learn#creative'), o)).toBe(true);
	});
	it('skips same-page anchors, sign in, other sites and signed-in pages', () => {
		expect(morphsTo('/', u('/#jobs'), o)).toBe(false);
		expect(morphsTo('/', u('/sign-in'), o)).toBe(false);
		expect(morphsTo('/', new URL('https://elsewhere.test/creative'), o)).toBe(false);
		expect(morphsTo('/', u('/my'), o)).toBe(false);
		expect(morphsTo('/', null, o)).toBe(false);
	});
});

describe('cardOpens', () => {
	const o = 'https://hub.example';
	const u = (p: string, origin = o) => new URL(p, origin);
	it('grows a card into another signed-in page', () => {
		expect(cardOpens('/admin/people', u('/admin/people/Sam'), o)).toBe(true);
		expect(cardOpens('/wiki', u('/wiki/sound-desk'), o)).toBe(true);
		expect(cardOpens('/my/learn/paths', u('/my/learn/c/basics?x=1'), o)).toBe(true);
	});
	it('leaves the same page, other sites and the public pages alone', () => {
		expect(cardOpens('/admin/people', u('/admin/people?q=s'), o)).toBe(false);
		expect(cardOpens('/admin/people', u('/admin/people/Sam', 'https://elsewhere.example'), o)).toBe(
			false
		);
		expect(cardOpens('/', u('/creative'), o)).toBe(false);
		expect(cardOpens('/my', u('/sign-in'), o)).toBe(false);
		expect(cardOpens('/my', null, o)).toBe(false);
	});
	it('uses one name, never a list of per-card names', () => {
		expect(CARD_VT).toBe('hub-card');
	});
});

describe('glideFrom', () => {
	it('moves a same-size marker by the gap between the two boxes', () => {
		const a = { left: 10, top: 20, width: 100, height: 80 };
		const b = { left: 120, top: 20, width: 100, height: 80 };
		expect(glideFrom(a, b)).toBe('translate(-110px, 0px) scale(1, 1)');
	});
	it('scales from the destination size, counting the outset on both sides', () => {
		const a = { left: 0, top: 0, width: 94, height: 44 };
		const b = { left: 0, top: 50, width: 194, height: 44 };
		expect(glideFrom(a, b, 3)).toBe('translate(0px, -50px) scale(0.5, 1)');
	});
});

describe('sameBox', () => {
	it('is true only for a marker that has not moved or changed size', () => {
		const a = { left: 10, top: 20, width: 100, height: 40 };
		expect(sameBox(a, { ...a, left: 10.2 })).toBe(true);
		expect(sameBox(a, { ...a, top: 64 })).toBe(false);
		expect(sameBox(a, { ...a, width: 140 })).toBe(false);
	});
});

describe('countUp', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.resetModules();
	});

	/** A page with just enough of a browser around it to say when a number is on screen. */
	async function page() {
		const win = new EventTarget();
		let tell: (on: boolean) => void = () => {};
		vi.stubGlobal('window', win);
		vi.stubGlobal('Node', { TEXT_NODE: 3 });
		vi.stubGlobal('getComputedStyle', () => ({ display: 'block' }));
		vi.stubGlobal('requestAnimationFrame', () => 1);
		vi.stubGlobal(
			'MutationObserver',
			class {
				observe() {}
				takeRecords() {}
			}
		);
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				constructor(say: (e: { isIntersecting: boolean }[]) => void) {
					tell = (on) => say([{ isIntersecting: on }]);
				}
				observe() {}
				disconnect() {}
			}
		);
		vi.resetModules();
		const { countUp } = await import('./motion.js');
		return {
			start: () => win.dispatchEvent(new Event('cv:started')),
			number: () => {
				const text = { nodeType: 3, nodeValue: '84%' };
				countUp({ firstChild: text, style: {} } as unknown as HTMLElement);
				return { text, onScreen: tell };
			}
		};
	}

	it('leaves a number alone that was on screen before the app started', async () => {
		const n = (await page()).number();
		n.onScreen(true);
		expect(n.text.nodeValue).toBe('84%');
	});
	it('counts one that is scrolled to, and one on a page opened later', async () => {
		const p = await page();
		const below = p.number();
		below.onScreen(false);
		below.onScreen(true);
		expect(below.text.nodeValue).toBe('0%');
		p.start();
		const later = p.number();
		later.onScreen(true);
		expect(later.text.nodeValue).toBe('0%');
	});
});

describe('ripple', () => {
	afterEach(() => vi.unstubAllGlobals());
	it('staggers each box and caps the delay; does nothing under reduced motion', () => {
		const calls: number[] = [];
		const box = () => ({ animate: (_k: unknown, o: { delay: number }) => calls.push(o.delay) });
		const boxes = Array.from({ length: 12 }, box) as unknown as Element[];
		vi.stubGlobal('matchMedia', () => ({ matches: false }));
		ripple(boxes);
		expect(calls.slice(0, 3)).toEqual([0, 35, 70]);
		expect(Math.max(...calls)).toBe(280);
		calls.length = 0;
		vi.stubGlobal('matchMedia', () => ({ matches: true }));
		ripple(boxes);
		expect(calls).toEqual([]);
	});
});
