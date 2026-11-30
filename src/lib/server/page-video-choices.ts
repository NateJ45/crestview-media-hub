// The clips a public page editor may offer: ready library videos only (isPublicReady, so a
// release with who approved it, described, and not held). The save-time check in the page
// editor's action stays the authority; this list only keeps the picker honest.
import { isPublicReady, listMedia, videoPoster, type Media } from './media.js';

export type VideoChoice = {
	ref: string;
	/** The still for the clip, or null when it has none (a drawn panel stands in). */
	poster: string | null;
	name: string;
	alt: string;
	/** "0:42", or "" when the length is not known. */
	length: string;
};

/** Seconds as "m:ss" for a thumbnail line; empty when unknown. */
export function lengthWords(seconds: number | null | undefined): string {
	if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0)
		return '';
	const s = Math.round(seconds);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Library videos as choices; anything not ready for a public page is dropped. */
export async function videoChoices(db: D1Database): Promise<VideoChoice[]> {
	const ready = (await listMedia(db, { filter: 'ready', kind: 'video' })).filter(isPublicReady);
	return Promise.all(
		ready.map(async (m: Media) => {
			const poster = await videoPoster(db, m, { publicOnly: true });
			return {
				ref: `media:${m.id}`,
				poster: poster?.src ?? null,
				name: m.name,
				alt: m.alt,
				length: lengthWords(m.duration)
			};
		})
	);
}
