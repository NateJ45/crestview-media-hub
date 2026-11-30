// Section identity for the guides: one icon and one colour per top-level section, taken from
// the existing tokens (job colours for the job sections, amber for "Something is wrong",
// navy for "Start here", quiet grey for reference sections). Also: which guide a checklist
// should point to. Pure, so the reader, the checklist and the tests share it.
import type { WikiPageSummary } from './types.js';

export type SectionTone =
	'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video' | 'warn' | 'info' | 'neutral';
export type SectionIcon =
	'route' | 'wrench' | 'mic' | 'slides' | 'live' | 'camera' | 'home' | 'list' | 'clock' | 'book';

export interface SectionLook {
	id: string;
	icon: SectionIcon;
	tone: SectionTone;
}

const LOOKS: Record<string, Omit<SectionLook, 'id'>> = {
	start: { icon: 'route', tone: 'info' },
	troubleshooting: { icon: 'wrench', tone: 'warn' },
	sound: { icon: 'mic', tone: 'sound' },
	slides: { icon: 'slides', tone: 'pp' },
	stream: { icon: 'live', tone: 'stream' },
	cameras: { icon: 'camera', tone: 'cam' },
	creative: { icon: 'camera', tone: 'photo' },
	worship: { icon: 'mic', tone: 'neutral' },
	rooms: { icon: 'home', tone: 'neutral' },
	equipment: { icon: 'list', tone: 'neutral' },
	history: { icon: 'clock', tone: 'neutral' }
};

/** The section a guide belongs to: the first part of its slug, else its area. */
export function sectionOf(page: { slug: string; area?: string }): SectionLook {
	const top = page.slug.split('/')[0] ?? '';
	if (LOOKS[top]) return { id: top, ...LOOKS[top] };
	if (page.area && LOOKS[page.area]) return { id: page.area, ...LOOKS[page.area] };
	return { id: top, icon: 'book', tone: 'neutral' };
}

/** The guide section for each checklist job key. */
export const JOB_AREA: Record<string, string> = {
	sound: 'sound',
	pp: 'slides',
	stream: 'stream',
	cam: 'cameras'
};

/** True when the guide belongs to one of the four job sections (it has a checklist). */
export const isJobSection = (slug: string): boolean =>
	Object.values(JOB_AREA).includes(slug.split('/')[0] ?? '');

/**
 * The guide a checklist for this job and service should open: the section's setup guide for
 * that service ("traditional" or "contemporary" in its slug, a setup page first), else the
 * section's own front page, else nothing. Slugs never change, so the link stays good.
 */
export function guideForJob(
	pages: Pick<WikiPageSummary, 'slug' | 'title' | 'archivedAt'>[],
	job: string,
	service: string
): { slug: string; title: string } | null {
	const area = JOB_AREA[job];
	if (!area) return null;
	const live = pages.filter((p) => !p.archivedAt);
	const s = service.toLowerCase();
	const svc = s.includes('contemp') ? 'contemporary' : s.includes('trad') ? 'traditional' : '';
	const inArea = live.filter((p) => p.slug.startsWith(`${area}/`));
	if (svc) {
		const forSvc = inArea.filter((p) => (p.slug.split('/').pop() ?? '').includes(svc));
		const pick = forSvc.find((p) => p.slug.includes('setup')) ?? forSvc[0];
		if (pick) return { slug: pick.slug, title: pick.title };
	}
	const front = live.find((p) => p.slug === area);
	return front ? { slug: front.slug, title: front.title } : null;
}
