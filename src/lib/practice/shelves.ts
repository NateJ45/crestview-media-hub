// The Practice page's shelves (DESIGN.md "Practice drills", 2027-01-02): one a job area, in booth
// order, each with that job's practice screens and its quick rounds. Every drill and every
// practice screen sits on exactly one shelf (shelves.spec.ts). Pure.
import { jobKeyOf } from '#lib/catalog.js';
import type { CheckedKey } from '#lib/hub-settings.js';
import type { Panel } from '#lib/panels/types.js';
import type { RailSunday } from '#lib/top-rail.js';
import { TRAINERS, type TrainerId } from '#lib/trainers.js';
import { DRILLS, type Drill, type DrillId } from './drills.js';

export interface Shelf {
	id: string;
	title: string;
	/** The job keys (catalog.ts) whose practice screens and dates belong here. */
	jobs: readonly string[];
	ids: readonly DrillId[];
}

/** What the page needs of a panel: the load sends this, never the panel's whole drawing. */
export type ShelfPanel = Pick<Panel, 'id' | 'name' | 'line' | 'job'>;

/** A practice screen as a shelf shows it: one of the trainers, or a panel of the booth's gear. */
export interface ShelfScreen {
	/** Its "Being checked" mark in Hub settings. */
	key: CheckedKey;
	picture: TrainerId | 'panel';
	title: string;
	line: string;
	href: string;
	/** The words of the button that opens it. */
	action: string;
}

export const SHELVES: readonly Shelf[] = [
	{
		id: 'sound',
		title: 'Sound',
		jobs: ['sound'],
		ids: ['find-the-control', 'find-the-fault', 'trace-the-signal']
	},
	{ id: 'slides', title: 'Slides', jobs: ['pro'], ids: ['on-cue', 'screens-on-cue'] },
	{
		id: 'stream',
		title: 'Stream and camera',
		jobs: ['stream', 'camera'],
		ids: ['which-first', 'stream-check', 'frame-it', 'on-air', 'find-on-panel']
	},
	{
		id: 'creative',
		title: 'Photo and video',
		jobs: ['photo', 'video'],
		ids: ['shoot-or-skip', 'dim-room', 'fix-the-cut', 'recap-clip']
	},
	{ id: 'all', title: 'For every job', jobs: [], ids: ['signal-path', 'fix-or-flag'] }
];

/** The shelves with their drills; a drill on no shelf lands on the last one, so none is lost. */
export function drillShelves(drills: readonly Drill[] = DRILLS): (Shelf & { drills: Drill[] })[] {
	const placed = new Set(SHELVES.flatMap((s) => s.ids));
	const loose = drills.filter((d) => !placed.has(d.id));
	return SHELVES.map((s, i) => ({
		...s,
		drills: [
			...s.ids.map((id) => drills.find((d) => d.id === id)).filter((d): d is Drill => !!d),
			...(i === SHELVES.length - 1 ? loose : [])
		]
	})).filter((s) => s.drills.length);
}

/** A shelf's practice screens: its jobs' trainers, then the gear's panels. */
export function shelfScreens(
	shelf: Pick<Shelf, 'jobs'>,
	panels: readonly ShelfPanel[]
): ShelfScreen[] {
	return [
		...TRAINERS.filter((t) => shelf.jobs.includes(t.jobs[0])).map((t) => ({
			key: t.id,
			picture: t.id,
			title: t.title,
			line: t.line,
			href: t.href,
			action: t.action
		})),
		...panels
			.filter((p) => shelf.jobs.includes(p.job))
			.map((p) => ({
				key: `panel-${p.id}` as CheckedKey,
				picture: 'panel' as const,
				title: p.name,
				line: p.line,
				href: `/my/learn/panels/${p.id}`,
				action: 'Open it'
			}))
	];
}

/** The shelf a schedule's job word ("ProPresenter") belongs to, or null. */
export const shelfOf = (role: string | null | undefined): string | null =>
	(role && SHELVES.find((s) => s.jobs.includes(jobKeyOf(role)))?.id) || null;

/** The shelves with one of them first; every other keeps its place. */
export const ownFirst = <S extends { id: string }>(
	shelves: readonly S[],
	own: string | null
): S[] => [...shelves.filter((s) => s.id === own), ...shelves.filter((s) => s.id !== own)];

/** "You are on Sound on Sunday, January 10." What the page says over your own shelf. */
export function nextWords(next: Pick<RailSunday, 'date' | 'role' | 'shadow'>): string {
	const day = new Date(`${next.date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
	return `You are ${next.shadow ? 'watching' : 'on'} ${next.role} on ${day}.`;
}
