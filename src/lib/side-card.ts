// The one card at the foot of the wide sidebar (Sidebar.svelte, DESIGN.md "Sidebar foot").
// Pure, no bindings. It shows the person's own next thing and nothing else: "Get set up" while
// that card still has steps, else the next step of the job path they are on, else nothing.
// Own numbers only, never red, nothing that counts down; it hides on the page it points at,
// so the same action is never on screen twice.
import { firstRunSteps, showFirstRun, type FirstRunState } from './first-run.js';

export type SideCard =
	| { kind: 'setup'; href: string; done: number; total: number }
	| {
			kind: 'path';
			href: string;
			/** "Sound", the path's job. */
			label: string;
			/** The next step's title. */
			title: string;
			done: number;
			total: number;
	  };

/** The parts of the next learning step the card needs (my-dashboard.ts `NextStep`). */
export interface SidePath {
	job: string;
	label: string;
	title: string;
	done: number;
	total: number;
}

export function sideCardFrom(
	firstRun: FirstRunState | null,
	feedOn: boolean,
	path: SidePath | null
): SideCard | null {
	if (firstRun && showFirstRun(firstRun, feedOn)) {
		const steps = firstRunSteps(feedOn);
		return {
			kind: 'setup',
			href: '/my',
			done: steps.filter((s) => firstRun.done.includes(s.id)).length,
			total: steps.length
		};
	}
	if (path && path.total > 0 && path.done < path.total) {
		return {
			kind: 'path',
			href: `/my/learn/paths?job=${encodeURIComponent(path.job)}`,
			label: path.label,
			title: path.title,
			done: path.done,
			total: path.total
		};
	}
	return null;
}

/** The pages that already show the card's own content: there the card stays away. */
export function sideCardHidden(card: SideCard, pathname: string): boolean {
	const p = pathname.replace(/\/+$/, '') || '/';
	if (p === '/my') return true; // My Sundays carries both Get set up and the path line
	return card.kind === 'path' && p === '/my/learn/paths';
}
