// Shelved Sunday features (Nathan, 2026-12-06: This Sunday is about how your job works, so the
// rest is kept but out of sight). The same idea as SHELVED_HOME (home/persona.ts) and
// SHELVED_NAV (team.ts): each feature keeps its code, tables, pages and tests, and taking its
// name out of this list brings every entry point back. Pure, no bindings.
//
// - 'live-run': calling a service from the hub. No Start button, no caller controls, no live
//   dock, no pre-flight station taps, no "Live runs" tab; a run cannot be started (the /live
//   start door refuses), so nothing downstream ever sees one. The rail's clock keeps to the
//   schedule and stops asking about a run.
// - 'problem-report': the "I have a problem" flag during a service, and the show report.
// - 'recap': the Sunday recap. Not made on Monday, no tab, no row on home, no For you item.
//   `/my/recap/<date>` and `/admin/recap` still open by address for recaps already made.
export type SundayFeature = 'live-run' | 'problem-report' | 'recap';

export const SHELVED_SUNDAY: readonly SundayFeature[] = ['live-run', 'problem-report', 'recap'];

export const sundayShelved = (f: SundayFeature): boolean => SHELVED_SUNDAY.includes(f);

/** Leader pages with no tab while their feature is shelved: they open by address, with a way back. */
export const SHELVED_ADMIN: readonly string[] = [
	...(sundayShelved('live-run') ? ['/admin/live'] : []),
	...(sundayShelved('recap') ? ['/admin/recap'] : [])
];
