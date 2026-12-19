// The parts of /admin/report, as `reportsLoad` returns them (server/reports-route.ts).
import type { reportsLoad } from '#lib/server/reports-route.js';

export type ReportsData = Awaited<ReturnType<typeof reportsLoad>>;
export type ReportPart = Extract<ReportsData, { show: 'report' }>;
export type HealthPart = Extract<ReportsData, { show: 'health' }>;
export type SongsPart = Extract<ReportsData, { show: 'songs' }>;
export type AvHealthData = Extract<HealthPart, { team: 'av' }>['health'];
export type CreativeHealthData = Extract<HealthPart, { team: 'creative' }>['creativeHealth'];
export type SongsData = SongsPart['songs'];
/** What the Show and Team menus need, on every part. */
export type ReportsNav = Pick<ReportsData, 'shows' | 'teams' | 'team'>;
