// Section looks and the checklist's guide link. Invented slugs only.
import { describe, expect, it } from 'vitest';
import { guideForJob, isJobSection, sectionOf } from './sections';

const p = (slug: string, archivedAt: string | null = null) => ({
	slug,
	title: `Title of ${slug}`,
	archivedAt
});

describe('sectionOf', () => {
	it('takes the section from the first part of the slug', () => {
		expect(sectionOf({ slug: 'sound/desk' })).toMatchObject({
			id: 'sound',
			tone: 'sound',
			icon: 'mic'
		});
		expect(sectionOf({ slug: 'troubleshooting' })).toMatchObject({ tone: 'warn', icon: 'wrench' });
	});
	it('gives the Creative team guides the photo colour and a camera', () => {
		expect(sectionOf({ slug: 'creative/shot-lists' })).toMatchObject({
			id: 'creative',
			tone: 'photo',
			icon: 'camera'
		});
		expect(isJobSection('creative/shot-lists')).toBe(false);
	});
	it('falls back to the area, then to a plain book', () => {
		expect(sectionOf({ slug: 'misc/thing', area: 'stream' }).tone).toBe('stream');
		expect(sectionOf({ slug: 'misc/thing', area: '' })).toMatchObject({
			icon: 'book',
			tone: 'neutral'
		});
	});
	it('knows the job sections', () => {
		expect(isJobSection('cameras/atem')).toBe(true);
		expect(isJobSection('rooms/network')).toBe(false);
	});
});

describe('guideForJob', () => {
	const pages = [
		p('sound'),
		p('sound/traditional-setup'),
		p('sound/contemporary-setup'),
		p('sound/x32-basics'),
		p('slides'),
		p('slides/traditional-setup', '2026-01-01'),
		p('stream'),
		p('stream/contemporary-stream'),
		p('cameras/atem')
	];
	it('picks the setup guide for that service', () => {
		expect(guideForJob(pages, 'sound', 'Traditional')?.slug).toBe('sound/traditional-setup');
		expect(guideForJob(pages, 'sound', 'Contemporary 9:30')?.slug).toBe('sound/contemporary-setup');
		expect(guideForJob(pages, 'stream', 'Contemporary')?.slug).toBe('stream/contemporary-stream');
	});
	it('skips archived guides and falls back to the section page', () => {
		expect(guideForJob(pages, 'pp', 'Traditional')?.slug).toBe('slides');
		expect(guideForJob(pages, 'stream', 'Traditional')?.slug).toBe('stream');
	});
	it('gives nothing when there is no guide or the job is unknown', () => {
		expect(guideForJob(pages, 'cam', 'Traditional')).toBeNull();
		expect(guideForJob(pages, 'lights', 'Traditional')).toBeNull();
	});
});
