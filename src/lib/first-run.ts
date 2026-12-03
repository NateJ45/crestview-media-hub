// The "Get set up" steps on My Sundays, shared by the card and the server (first-run.ts).
// Pure, no bindings. The order here is the order on the card: "Start here" (`start`), then
// "Make it yours" (`yours`), which stays folded until the first group is done. `minutes` is
// the small time shown beside a step still to do. A step is done when it is done OR skipped:
// both tick it the same way, so someone who never wants the calendar still finishes.
import { SETUP_CARD_IDS } from './setup-steps.js';

export const FIRST_RUN_STEPS = [
	{ id: 'tour', title: 'Take the tour', group: 'start', minutes: 1 },
	{ id: 'profile', title: 'Set up your profile', group: 'start', minutes: 2 },
	{ id: 'learn', title: "Open your job's learning path", group: 'start', minutes: 1 },
	{ id: 'appearance', title: 'Pick how the hub looks', group: 'yours', minutes: 1 },
	{ id: 'calendar', title: 'Put your Sundays in your calendar', group: 'yours', minutes: 2 },
	{ id: 'home-screen', title: 'Put the hub on your phone', group: 'yours', minutes: 1 }
] as const;

export type FirstRunGroup = (typeof FIRST_RUN_STEPS)[number]['group'];
export const FIRST_RUN_GROUPS: { key: FirstRunGroup; title: string }[] = [
	{ key: 'start', title: 'Start here' },
	{ key: 'yours', title: 'Make it yours' }
];

/** "1 min", "2 min": the time beside a step. */
export const minutesWord = (n: number) => `${n} min`;

/** Remembered the same way but shown on their own card, not on Get set up: `churchfront` is
 *  the Churchfront card on My Sundays (gone once the person says they have joined), and
 *  `install-hint` is the one line about putting the hub on your phone, once put away, and
 *  `pack` is "Read the First Sunday pack" on the newcomer's Getting started card, and the
 *  `setup-*` ids are the coordinator "Switching it on" cards put away with "Not now"
 *  (src/lib/setup-steps.ts). */
export const EXTRA_STEPS = ['churchfront', 'install-hint', 'pack', ...SETUP_CARD_IDS] as const;

export type FirstRunStep = (typeof FIRST_RUN_STEPS)[number]['id'] | (typeof EXTRA_STEPS)[number];

export const isFirstRunStep = (v: unknown): v is FirstRunStep =>
	FIRST_RUN_STEPS.some((s) => s.id === v) || (EXTRA_STEPS as readonly unknown[]).includes(v);

export interface FirstRunState {
	done: FirstRunStep[];
	dismissed: boolean;
}

/** The steps this person can do now: the calendar step only while the feed is on. */
export const firstRunSteps = (feedOn: boolean) =>
	FIRST_RUN_STEPS.filter((s) => feedOn || s.id !== 'calendar');

/** The card shows until every step it offers is done or the person puts it away. */
export const showFirstRun = (s: FirstRunState, feedOn = true): boolean =>
	!s.dismissed && firstRunSteps(feedOn).some((x) => !s.done.includes(x.id));
