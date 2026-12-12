// The reel hero, the job card fan, the video refs and the pure helpers behind them.
import { describe, expect, it } from 'vitest';
import { defaultPage } from '#lib/content/pages/index.js';
import { jobItems } from '#lib/content/pages/shared.js';
import { photoRefs, videoRefs, emptyBlock } from './edit';
import {
	aside,
	DEFAULT_PANELS,
	fanCards,
	FAN_TILTS,
	portionIndex,
	splitKnockout,
	tiltFor
} from './fan';
import { validatePageMeta } from './validate';
import { pickVideo, type LibraryVideos } from './videos';

const page = (blocks: unknown[]) => ({
	seo: { title: 'Test', description: '', image: null },
	blocks
});
const hero = {
	id: 'hero',
	type: 'hero',
	variant: 'reel',
	title: 'Help',
	lede: 'Words',
	photo: null,
	buttons: [{ label: 'Try a Sunday', href: '/try' }],
	badges: [],
	sunday: 'hide',
	knockout: 'Make Sunday happen',
	video: null,
	videoTall: null,
	stills: [{ photo: 'media:one' }],
	jobs: 'show'
};
const problems = (blocks: unknown[]) => {
	const r = validatePageMeta(page(blocks));
	return r.ok ? [] : r.problems;
};

describe('reel hero validation', () => {
	it('accepts the reel with every new field', () => {
		expect(problems([hero])).toEqual([]);
	});

	it('still accepts a stored hero that predates the new fields', () => {
		const { knockout, video, videoTall, stills, jobs, ...old } = hero;
		void [knockout, video, videoTall, stills, jobs];
		expect(problems([{ ...old, variant: 'photo' }])).toEqual([]);
	});

	it('rejects a bad video ref, a bad still and more than 8 stills', () => {
		expect(problems([{ ...hero, video: 'https://x.test/a.mp4' }])[0]).toContain('media:<id>');
		expect(problems([{ ...hero, videoTall: 'clip' }])[0]).toContain('media:<id>');
		expect(problems([{ ...hero, stills: [{ photo: 'nope' }] }])[0]).toContain('media:<id>');
		const nine = Array.from({ length: 9 }, () => ({ photo: 'media:one' }));
		expect(problems([{ ...hero, stills: nine }])[0]).toContain('at most 8');
		expect(problems([{ ...hero, jobs: 'maybe' }])[0]).toContain('should be one of');
	});

	it('accepts a library video ref', () => {
		expect(
			problems([{ ...hero, video: 'media:opening-reel', videoTall: 'media:opening-tall' }])
		).toEqual([]);
	});
});

describe('fan jobCards validation', () => {
	const jobs = {
		id: 'jobs',
		type: 'jobCards',
		variant: 'fan',
		title: 'Four jobs',
		lede: '',
		link: null,
		timeNote: '',
		jobs: jobItems(),
		panels: DEFAULT_PANELS
	};
	it('accepts the fan with panels, and without them (older copies)', () => {
		expect(problems([jobs])).toEqual([]);
		const { panels, ...old } = jobs;
		void panels;
		expect(problems([old])).toEqual([]);
	});
	it('rejects a panel without words and a style that is not listed', () => {
		expect(problems([{ ...jobs, panels: [{ big: '4' }] }])[0]).toContain('panels[0]');
		expect(problems([{ ...jobs, variant: 'slider' }])[0]).toContain('should be one of');
	});
});

describe('video refs', () => {
	const lib: LibraryVideos = {
		ready: {
			id: 'ready',
			src: '/media/ready/video.mp4',
			poster: null,
			posterSet: null,
			width: 1920,
			height: 1080,
			duration: 12,
			alt: 'A clip',
			objectPosition: '50% 50%'
		},
		held: null
	};
	it('resolves only a video loadPage found ready', () => {
		expect(pickVideo('media:ready', lib)?.src).toBe('/media/ready/video.mp4');
	});
	it('gives null for unknown, not-ready, malformed or empty refs, and with no library', () => {
		expect(pickVideo('media:held', lib)).toBeNull();
		expect(pickVideo('media:missing', lib)).toBeNull();
		expect(pickVideo('ready', lib)).toBeNull();
		expect(pickVideo('media:../x', lib)).toBeNull();
		expect(pickVideo(null, lib)).toBeNull();
		expect(pickVideo('media:ready', null)).toBeNull();
		expect(pickVideo('media:ready', undefined)).toBeNull();
		expect(pickVideo('media:toString', lib)).toBeNull();
	});
	it('videoRefs lists videos apart from photos', () => {
		const meta = page([{ ...hero, video: 'media:opening-reel' }]) as never;
		expect(videoRefs(meta)).toEqual([{ at: 'blocks[0].video', ref: 'media:opening-reel' }]);
		expect(photoRefs(meta).map((r) => r.ref)).toEqual(['media:one']);
	});
	it('a new reel section starts with empty video fields', () => {
		const b = emptyBlock('hero', []) as unknown as Record<string, unknown>;
		expect(b.video).toBeNull();
		expect(b.videoTall).toBeNull();
		expect(b.stills).toEqual([]);
	});
});

describe('the home default', () => {
	it('uses the film hero (2026-11-30) and, since 2026-12-12, the control room on the AV page, and validates', () => {
		const home = defaultPage('av');
		const h = home.blocks.find((b) => b.type === 'hero');
		const j = home.blocks.find((b) => b.type === 'controlRoom');
		expect(h).toMatchObject({ variant: 'film', title: 'Help Sunday happen' });
		expect(h).toMatchObject({
			video: 'media:hub-hero-16x9-v2',
			videoTall: 'media:hub-hero-9x16-v2'
		});
		expect(j).toMatchObject({ type: 'controlRoom' });
		expect(validatePageMeta(home).ok).toBe(true);
	});

	it('home asks for the team strip with one ready-made clip per team (step 1 of the lift plan)', () => {
		const h = defaultPage('home').blocks.find((b) => b.type === 'hero');
		expect(h).toMatchObject({
			chapters: 'teams',
			chapterAv: 'media:hub-hero-16x9-v2',
			chapterCreative: 'media:creative-hero-16x9-v2',
			chapterWorship: 'media:life-clip-choir-row'
		});
	});

	it('the chapter clips are videos the loader resolves, and a bad one is refused', () => {
		const home = defaultPage('home');
		const refs = videoRefs(home).map((r) => r.ref);
		expect(refs).toEqual(
			expect.arrayContaining([
				'media:hub-hero-16x9-v2',
				'media:creative-hero-16x9-v2',
				'media:life-clip-choir-row'
			])
		);
		const bad = {
			...home,
			blocks: home.blocks.map((b) => (b.type === 'hero' ? { ...b, chapterAv: 'clip' } : b))
		};
		expect(validatePageMeta(bad as typeof home).ok).toBe(false);
	});

	it('stored home pages without the new fields still validate (they show no strip)', () => {
		const home = defaultPage('home');
		const old = {
			...home,
			blocks: home.blocks.map((b) => {
				if (b.type !== 'hero') return b;
				const { chapters, chapterAv, chapterCreative, chapterWorship, ...rest } = b;
				void [chapters, chapterAv, chapterCreative, chapterWorship];
				return rest;
			})
		};
		expect(validatePageMeta(old as typeof home).ok).toBe(true);
	});
});

describe('fan helpers', () => {
	it('tilts are fixed per index, never random', () => {
		expect(FAN_TILTS.slice(0, 4)).toEqual([-4, 3, -2, 4]);
		expect(tiltFor(0)).toBe(tiltFor(0));
		expect(tiltFor(FAN_TILTS.length)).toBe(FAN_TILTS[0]);
	});

	it('puts a panel between jobs, never after the last one', () => {
		const cards = fanCards(jobItems(), DEFAULT_PANELS);
		expect(cards.map((c) => c.kind)).toEqual([
			'job',
			'panel',
			'job',
			'panel',
			'job',
			'panel',
			'job'
		]);
		expect(cards.map((c) => c.tilt)).toEqual([...FAN_TILTS]);
		const jobsOnly = fanCards(jobItems(), []);
		expect(jobsOnly.every((c) => c.kind === 'job')).toBe(true);
	});

	it('a panel takes the colour of the job before it', () => {
		const cards = fanCards(jobItems(), DEFAULT_PANELS);
		const first = cards[0];
		const panel = cards[1];
		expect(first.kind === 'job' && panel.kind === 'panel' && panel.tone === first.job.key).toBe(
			true
		);
	});

	it('finds the slice of the row under the pointer', () => {
		expect(portionIndex(0, 0, 700, 7)).toBe(0);
		expect(portionIndex(99, 0, 700, 7)).toBe(0);
		expect(portionIndex(100, 0, 700, 7)).toBe(1);
		expect(portionIndex(350, 0, 700, 7)).toBe(3);
		expect(portionIndex(700, 0, 700, 7)).toBe(6);
		expect(portionIndex(150, 100, 700, 7)).toBe(0);
		expect(portionIndex(-1, 0, 700, 7)).toBeNull();
		expect(portionIndex(701, 0, 700, 7)).toBeNull();
		expect(portionIndex(10, 0, 0, 7)).toBeNull();
		expect(portionIndex(10, 0, 700, 0)).toBeNull();
	});

	it('neighbours step aside, the raised card and a resting row stay put', () => {
		expect(aside(0, 2)).toBeLessThan(0);
		expect(aside(4, 2)).toBeGreaterThan(0);
		expect(aside(2, 2)).toBe(0);
		expect(aside(3, null)).toBe(0);
	});
});

describe('splitKnockout', () => {
	it('splits the words over the lines, never cutting a word', () => {
		expect(splitKnockout('Make Sunday happen', 3)).toEqual(['Make', 'Sunday', 'happen']);
		expect(splitKnockout('Make Sunday happen', 2)).toEqual(['Make Sunday', 'happen']);
		expect(splitKnockout('Make Sunday happen', 1)).toEqual(['Make Sunday happen']);
	});
	it('has no more lines than words, and copes with odd spacing', () => {
		expect(splitKnockout('Sunday', 3)).toEqual(['Sunday']);
		expect(splitKnockout('  Make   Sunday ', 2)).toEqual(['Make', 'Sunday']);
		expect(splitKnockout('', 2)).toEqual(['']);
	});
});
