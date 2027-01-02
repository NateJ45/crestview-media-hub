// What a service date opens on a press, fetched once the page is idle (`Late`): one of each for the
// whole page, so its sections share them. Ask with `soon()` only for the people who can open it.
import { Late } from '#lib/late.svelte.js';

/** A leader's: add or move a file, what we need, a shoot's form, the day's history. */
export const dayPanels = new Late(() => import('./day-panels.js'));
/** Anybody who serves that day: "Your part" and "I can't make it". */
export const partPanel = new Late(() => import('./PartPanel.svelte'));
/** A shoot's crew: the shots to tick off. */
export const shotList = new Late(() => import('#lib/components/shoots/ShotChecklist.svelte'));
/** "Read this week's document". */
export const plannerDocs = new Late(() => import('#lib/components/team/PlannerDocs.svelte'));
