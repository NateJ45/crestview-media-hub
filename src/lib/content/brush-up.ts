// "Brush up" links beside each role's checklist: one to three short, free trainings from
// Churchfront, shortest first, each with its time so it fits in before Sunday. Links only:
// their terms allow linking to public content, never re-hosting it. Portal courses need a
// free Churchfront account (each volunteer signs in with their own).
// Source: the Churchfront research note (2026-11-21).

export interface BrushUp {
	title: string;
	href: string;
	minutes: number;
	/** 'video' plays on YouTube with no account; 'course' needs a free Churchfront account. */
	kind: 'video' | 'course';
}

export const BRUSH_UP: Record<string, BrushUp[]> = {
	Camera: [
		{
			title: 'Video 101: video fundamentals',
			href: 'https://app.churchfront.com/learn/video-101',
			minutes: 15,
			kind: 'course'
		},
		{
			title: 'Camera operator training for churches',
			href: 'https://www.youtube.com/watch?v=Ee0dPih39fw',
			minutes: 40,
			kind: 'video'
		}
	],
	Sound: [
		{
			title: 'Audio 101: the basics of sound and mixing',
			href: 'https://app.churchfront.com/learn/audio-101',
			minutes: 25,
			kind: 'course'
		}
	],
	ProPresenter: [
		{
			title: 'ProPresenter crash course for churches',
			href: 'https://www.youtube.com/watch?v=0qNOuSN31jQ',
			minutes: 32,
			kind: 'video'
		}
	],
	Stream: [
		{
			title: '4 simple steps to live streaming',
			href: 'https://www.youtube.com/watch?v=XUV42UEiP38',
			minutes: 26,
			kind: 'video'
		}
	]
};

/** The links for these roles, each role once, shortest first within a role. */
export function brushUpFor(roles: string[]): { role: string; links: BrushUp[] }[] {
	return [...new Set(roles)]
		.filter((r) => BRUSH_UP[r]?.length)
		.map((role) => ({ role, links: [...BRUSH_UP[role]].sort((a, b) => a.minutes - b.minutes) }));
}
