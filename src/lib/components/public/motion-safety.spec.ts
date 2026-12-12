// PUBLIC-LIFT-PLAN step 8, part 1: the entrance may only add to something readable. The fault
// of 2026-12-11 (h1 line at translateY(140px), the stage at opacity 0, six seconds after load in
// a background tab) came from GSAP `from()` tweens that hide their target at once and wait for a
// ScrollTrigger. These checks fail if (a) the server render of Watch or Learn hides the h1 or the
// stage (this is what a visitor with script off, or before script runs, gets), (b) the CSS hold
// on headings is not tied to the script's own `html.js` class, or (c) the watchdog stops
// finishing an on-screen entrance that never ran.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { defaultPage } from '#lib/content/pages/index.js';
import type { GuidesBlock, HeroBlock, LiveStageBlock } from '#lib/blocks/types.js';
import { SETTLE_AT, settleInView, settleNow, type Settleable } from './motion-safety.js';

const state = vi.hoisted(() => ({
	page: {
		url: new URL('https://hub.example/watch'),
		data: {} as Record<string, unknown>
	}
}));
vi.mock('$app/state', () => state);

const { default: HeroPage } = await import('#lib/components/blocks/parts/HeroPage.svelte');
const { default: LiveStageBlockView } =
	await import('#lib/components/blocks/LiveStageBlock.svelte');
const { default: GuidesIndex } = await import('#lib/components/blocks/parts/GuidesIndex.svelte');

const find = <T>(slug: 'watch' | 'learn', type: string) =>
	defaultPage(slug).blocks.find((b) => b.type === type) as T;

/** Any hiding the server render could carry: inline styles, hidden, aria-hidden on the node. */
const hides = (tag: string) =>
	/style="[^"]*(opacity:\s*0|visibility:\s*hidden|display:\s*none|translate)/.test(tag) ||
	/\shidden(\s|=|>)/.test(tag) ||
	/aria-hidden="true"/.test(tag);

const feed = {
	sermons: [
		{
			id: 'a',
			title: 'A recent service',
			date: '2026-12-07',
			thumb: null,
			href: 'https://subsplash.example/a'
		},
		{
			id: 'b',
			title: 'The one before',
			date: '2026-11-30',
			thumb: null,
			href: 'https://subsplash.example/b'
		}
	],
	next: null
};

describe('server render, no script', () => {
	it('draws the Watch and Learn h1 readable', () => {
		for (const slug of ['watch', 'learn'] as const) {
			const html = render(HeroPage, { props: { block: find<HeroBlock>(slug, 'hero') } }).body;
			const h1 = /<h1[^>]*>[\s\S]*?<\/h1>/.exec(html)?.[0] ?? '';
			expect(h1, slug).toContain(slug === 'watch' ? 'Watch live' : 'Learn the jobs');
			expect(hides(/<h1[^>]*>/.exec(h1)?.[0] ?? ''), slug).toBe(false);
		}
	});

	it('draws the stage readable, with and without recent services, and never held for an entrance', () => {
		const block = find<LiveStageBlock>('watch', 'liveStage');
		for (const props of [{ block }, { block, feed }]) {
			const html = render(LiveStageBlockView, { props }).body;
			const open =
				/<section[^>]*class="stage-wrap"[^>]*>|<section[^>]*stage-wrap[^>]*>/.exec(html)?.[0] ?? '';
			expect(open).toContain('data-no-reveal');
			expect(hides(open)).toBe(false);
			expect(html).toContain('Live stream');
		}
		const withFeed = render(LiveStageBlockView, { props: { block, feed } }).body;
		// Before script the selector is plain links to each service.
		expect(withFeed).toContain('href="https://subsplash.example/b"');
		expect(withFeed).toContain('Recent services');
		expect(withFeed).toContain('Watch on Subsplash');
	});

	it('draws the lesson index as real links, numbered, with its first row on the picture', () => {
		const html = render(GuidesIndex, {
			props: { block: find<GuidesBlock>('learn', 'guides') }
		}).body;
		expect(html).toMatch(/<ol class="rows[^"]*">/);
		expect(html.match(/<a class="row[^"]*" href="https:/g)?.length ?? 0).toBeGreaterThan(8);
		expect(html).toContain('01');
	});
});

describe('the CSS hold on headings', () => {
	it('only applies once script has set html.js (and motion is allowed)', () => {
		const css = readFileSync('src/app.css', 'utf8');
		const rules = [...css.matchAll(/([^{}]+)\{[^{}]*opacity:\s*0;[^{}]*\}/g)].map((m) => m[1]);
		const hold = rules.filter((sel) => /h2\.pub-display-2|\.pub-display-1/.test(sel));
		expect(hold.length).toBeGreaterThan(0);
		for (const sel of hold) expect(sel).toMatch(/html\.js:not\(\.calm\)/);
	});
});

describe('settleInView (the watchdog)', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	const tween = (p = 0) => {
		const t = {
			p,
			killed: false,
			paused() {
				return t;
			},
			progress(v?: number) {
				if (v === undefined) return t.p;
				t.p = v;
				return t;
			},
			scrollTrigger: { kill: () => (t.killed = true) }
		};
		return t as typeof t & Settleable;
	};
	const el = {} as Element;

	it('finishes an on-screen entrance that never ran, and lets go of its trigger', () => {
		const t = tween();
		expect(settleNow(t, el, () => true)).toBe(true);
		expect(t.p).toBe(1);
		expect(t.killed).toBe(true);
	});

	it('leaves an entrance below the fold, or one that already ran, alone', () => {
		const below = tween();
		expect(settleNow(below, el, () => false)).toBe(false);
		expect(below.p).toBe(0);
		const done = tween(1);
		expect(settleNow(done, el, () => true)).toBe(false);
		expect(done.killed).toBe(false);
	});

	it('looks on a timer, so a background tab is covered', () => {
		const t = tween();
		vi.stubGlobal('innerHeight', 800);
		const box = { getBoundingClientRect: () => ({ top: 100, bottom: 300 }) } as unknown as Element;
		settleInView(t, box);
		vi.advanceTimersByTime(SETTLE_AT[0] + 1);
		expect(t.p).toBe(1);
		vi.unstubAllGlobals();
	});
});
