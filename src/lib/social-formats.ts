// The format library's small pure helpers (docs/REFERENCE.md "Social desk"): the shoot brief that comes
// from a format's recipe and shot list, and which shoot kind fits a board format. The lists
// themselves (and `shotListOf`) live in social-lists.ts.
import type { LibraryFormat } from './social-lists.js';

/** A shoot's brief from a format: its recipe, then the shot list as "-" lines (one per shot). */
export function shotsBrief(f: Pick<LibraryFormat, 'recipe' | 'shots'>): string {
	const lines = f.shots.map((s) => `- ${s}`);
	return [f.recipe, ...(lines.length ? ['', 'Shots:', ...lines] : [])].join('\n').trim();
}

/** Photo, video or both for a board format: video formats ask for video, picture ones for photo. */
export function shootKindFor(fits: string): 'photo' | 'video' | 'both' {
	if (fits === 'clip' || fits === 'spotlight') return 'video';
	if (fits === 'photo-dump' || fits === 'quote') return 'photo';
	return 'both';
}
