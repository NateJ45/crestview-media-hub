import { describe, expect, it } from 'vitest';
import { jobs, jobsByTeam } from './hub';
import { joinFacts, tryHref } from './involved';
import { jobIcon, jobTime, tabFromHash } from './jobs';
import {
	guideLength,
	guideMeta,
	guideNote,
	guides,
	guidesFor,
	guideThumb,
	homeJob,
	startHere,
	type Guide
} from './learn';

const keys = jobs.map((j) => j.key);
// Guides exist for the AV team only so far; the Creative team's start-here videos come later.
const avKeys = jobsByTeam('av').map((j) => j.key);

describe('learn guides', () => {
	it('lists a lesson for two jobs once, under the first job it names', () => {
		const groups = [...avKeys, 'general' as const];
		const listed = groups.flatMap((j) => guidesFor(j).filter((g) => homeJob(g, groups) === j));
		expect(listed.map((g) => g.href).sort()).toEqual(guides.map((g) => g.href).sort());
		const both = guides.find((g) => g.jobs.length > 1);
		expect(both && homeJob(both, groups)).toBe(both?.jobs[0]);
		// Its first job has no group on this list, so the next one it names takes it.
		expect(both && homeJob(both, [both.jobs[1]])).toBe(both?.jobs[1]);
	});

	it('links out over https only, to the sources we checked', () => {
		const hosts = new Set([
			'www.youtube.com',
			'app.churchfront.com',
			'renewedvision.com',
			'support.subsplash.com'
		]);
		for (const g of guides) {
			const url = new URL(g.href);
			expect(url.protocol).toBe('https:');
			expect(hosts.has(url.host)).toBe(true);
		}
	});

	it('leaves out Churchfront training videos tagged Premium', () => {
		for (const g of guides) expect(g.href).not.toContain('/learn/watch/');
	});

	it('marks every Churchfront course as needing a free account, and no YouTube video', () => {
		for (const g of guides) {
			if (g.href.includes('app.churchfront.com')) expect(g.account).toBe(true);
			if (g.href.includes('youtube.com')) expect(g.account).toBe(false);
		}
	});

	it('only names our own desk (Behringer X32), never another console', () => {
		for (const g of guides) expect(`${g.title} ${g.blurb}`).not.toMatch(/Avantis|Allen|\bSQ\b/i);
		expect(guidesFor('sound').some((g) => g.title.includes('X32'))).toBe(true);
	});

	it('puts the X32 guide in the first three for Sound (the Jobs page shows three)', () => {
		expect(
			guidesFor('sound')
				.slice(0, 3)
				.some((g) => g.title.includes('X32'))
		).toBe(true);
	});

	it('has a free, no-account video to start with for every AV job', () => {
		for (const key of avKeys) {
			const g = startHere(key);
			expect(g?.account).toBe(false);
			expect(g?.href).toContain('youtube.com');
		}
	});

	it('only tags real jobs or general, and lists each guide once', () => {
		const ok = new Set<string>([...keys, 'general']);
		for (const g of guides) for (const j of g.jobs) expect(ok.has(j)).toBe(true);
		expect(new Set(guides.map((g) => g.href)).size).toBe(guides.length);
	});

	it('sorts a job’s guides start-here first, then shortest first', () => {
		const mk = (title: string, level: Guide['level'], minutes: number | null): Guide => ({
			title,
			href: `https://www.youtube.com/watch?v=${title}`,
			source: 'Churchfront',
			kind: 'Video',
			minutes,
			account: false,
			level,
			jobs: ['sound'],
			blurb: ''
		});
		const list = [mk('c', 'next', null), mk('b', 'next', 40), mk('a', 'start', 60)];
		expect(guidesFor('sound', list).map((g) => g.title)).toEqual(['a', 'b', 'c']);
		expect(guidesFor('cam', list)).toEqual([]);
	});

	it('says lengths and access in words', () => {
		expect(guideLength(32)).toBe('32 min');
		expect(guideLength(60)).toBe('1 hr');
		expect(guideLength(243)).toBe('4 hr 3 min');
		expect(guideLength(null)).toBeNull();
		const course = guides.find((g) => g.kind === 'Course')!;
		expect(guideMeta(course)).toMatch(/^Course · .+ · Free Churchfront account$/);
		const help = guides.find((g) => g.minutes === null)!;
		expect(guideMeta(help)).toBe(`${help.kind} · Free, no account`);
	});

	it("keeps the card's line to the kind, plus an account only when one is needed", () => {
		const course = guides.find((g) => g.kind === 'Course' && g.account)!;
		expect(guideNote(course)).toBe(`Course · Free ${course.source} account`);
		const video = guides.find((g) => g.kind === 'Video' && !g.account)!;
		expect(guideNote(video)).toBe('Video');
	});
});

describe('joining, on every public page', () => {
	it('answers what it is, the time it asks and how to start', () => {
		expect(joinFacts.map((f) => f.label)).toEqual(['What it is', 'Time it asks', 'How to start']);
		expect(tryHref).toBe('/try');
	});

	it('gives every job a time line and an icon', () => {
		for (const key of keys) {
			expect(jobTime[key].length).toBeGreaterThan(10);
			expect(jobIcon[key]).toBeTruthy();
		}
	});

	it('opens the job a link names, and nothing for an unknown one', () => {
		expect(tabFromHash('#tab-stream', keys)).toBe(2);
		expect(tabFromHash('#stream', keys)).toBe(2);
		expect(tabFromHash('', keys)).toBeNull();
		expect(tabFromHash('#lights', keys)).toBeNull();
	});
});

describe('learn and join copy', () => {
	it('has no em-dashes', () => {
		const copy = [
			...guides.flatMap((g) => [g.title, g.blurb]),
			...joinFacts.map((f) => f.text),
			...Object.values(jobTime)
		];
		for (const t of copy) expect(t).not.toContain('—');
	});
});

describe('guide thumbnails', () => {
	it('derives a YouTube still and nothing for other sources', () => {
		expect(guideThumb('https://www.youtube.com/watch?v=abc_DEF-123')).toBe(
			'https://i.ytimg.com/vi/abc_DEF-123/hqdefault.jpg'
		);
		expect(guideThumb('https://churchfront.com/courses/audio')).toBeNull();
	});
});
