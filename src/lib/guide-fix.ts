// "Something is wrong in this guide": whose leaders hear about it, and the door that puts it right.
// Apart from #lib/feedback.ts, which every signed-in page carries.
import { jobKeyOf, jobRecord } from './catalog.js';
import { inWorshipArea } from './worship-access.js';

/**
 * Whose leaders look after a guide: the worship team's own shelf is theirs, else from the jobs on it
 * (stored by colour, "pp"), the Creative team's only when every job is theirs.
 */
export function guideTeam(jobs: readonly string[], area = ''): 'av' | 'creative' | 'worship' {
	if (inWorshipArea(area)) return 'worship';
	const teams = jobs.map((j) => jobRecord(jobKeyOf(j))?.team);
	return teams.length && teams.every((t) => t === 'creative') ? 'creative' : 'av';
}

/** A note about a guide or a lesson: its own words, opened for editing (`EditHere.arrive`). */
export function fixDoor(f: { doing: string; path: string }): string | null {
	const at = f.path.split(/[?#]/)[0];
	return at && /^Reading the (guide|lesson) "/.test(f.doing) ? `${at}?edit=1` : null;
}
