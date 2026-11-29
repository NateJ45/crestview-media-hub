// The one seam between the Sunday recap and Live Sunday mode. Live Sunday is built apart; until
// it is wired here the recap works without it (no timeline, no show report, no "next time"
// points). To wire it, return the last run for `date` from its own module in this shape.
import type { LiveRun } from '#lib/recap.js';

export type LiveRunSource = (db: D1Database, date: string) => Promise<LiveRun | null>;

export const liveRunFor: LiveRunSource = async () => null;
