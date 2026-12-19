// The page data of each Hub upkeep part, cut from the one load's return (upkeep-route.ts).
import type { upkeepLoad } from '#lib/server/upkeep-route.js';

export type UpkeepData = Awaited<ReturnType<typeof upkeepLoad>>;
export type FeedbackData = Extract<UpkeepData, { view: 'feedback' }>;
export type SearchData = Extract<UpkeepData, { view: 'search' }>;
export type SpeedData = Extract<UpkeepData, { view: 'speed' }>;
export type ChatData = Extract<UpkeepData, { view: 'chat' }>;
export type LogsData = Extract<UpkeepData, { view: 'logs' }>;
