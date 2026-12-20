// The parts of /admin/report ("Reports", `?show=`): the report itself (the default), Rota health
// (`?show=health`, with a Team menu `?team=av|creative`) and the Song log (`?show=songs`). Pure, so
// the page, the load and the forwards share one list. The health view's own switch (Load or
// Planning) is `?healthView=planning`, because `?view=` is the report's own (Trends, Cover...).
export const REPORT_SHOWS = ['report', 'health', 'songs'] as const;
export type ReportShow = (typeof REPORT_SHOWS)[number];

export const REPORT_SHOW_LABELS: Record<ReportShow, string> = {
	report: 'Report',
	health: 'Rota health',
	songs: 'Song log'
};

export const HEALTH_TEAMS = ['av', 'creative'] as const;
export type HealthTeam = (typeof HEALTH_TEAMS)[number];

export const HEALTH_TEAM_LABELS: Record<HealthTeam, string> = {
	av: 'AV',
	creative: 'Creative'
};

/** The address of a part (the report is the page's default, so no `show=`). */
export function reportShowHref(show: ReportShow, team?: HealthTeam): string {
	if (show === 'report') return '/admin/report';
	if (show === 'songs') return '/admin/report?show=songs';
	return team === 'creative'
		? '/admin/report?show=health&team=creative'
		: '/admin/report?show=health';
}
