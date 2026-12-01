// "Brush up" links beside each role's checklist: one to three short, free trainings,
// shortest first, each with its time so it fits in before Sunday. Links only, never
// re-hosted. Portal courses need a free Churchfront account (each volunteer signs in with
// their own). Source: the Churchfront research note (2026-11-21); X32 videos from YouTube.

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
	// Our desk is a Behringer X32 (Nathan, 2026-11-21): two short X32 videos made by a
	// church for its own sound team, then the general basics.
	Sound: [
		{
			title: 'Behringer X32: start-up and scenes',
			href: 'https://www.youtube.com/watch?v=zoygc9aAbqw',
			minutes: 4,
			kind: 'video'
		},
		{
			title: 'Behringer X32: gain and EQ',
			href: 'https://www.youtube.com/watch?v=Op5Zkg4i87M',
			minutes: 9,
			kind: 'video'
		},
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
export function brushUpFor(
	roles: string[],
	table: Record<string, BrushUp[]> = BRUSH_UP
): { role: string; links: BrushUp[] }[] {
	return [...new Set(roles)]
		.filter((r) => table[r]?.length)
		.map((role) => ({ role, links: [...table[role]].sort((a, b) => a.minutes - b.minutes) }));
}
