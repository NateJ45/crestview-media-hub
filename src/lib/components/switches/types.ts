// The parts of /admin/switches, as `switchesLoad` returns them (server/switches-route.ts).
import type { SwitchesData } from '#lib/server/switches-route.js';

export type { SwitchesData };
export type LinksData = Extract<SwitchesData, { view: 'links' }>;
export type BoothData = Extract<SwitchesData, { view: 'booth' }>;
/** The switches for someone with search.manage. */
export type SwitchesFullData = Extract<SwitchesData, { view: 'switches'; push: unknown }>;
/** The switches for someone with only the worship rows: nothing else is in the data. */
export type WorshipOnlyData = Exclude<
	Extract<SwitchesData, { view: 'switches' }>,
	{ push: unknown }
>;
