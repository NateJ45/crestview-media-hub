// ProPresenter's loaded playlist against the order of worship (README "Hub integrations").
// Pure and import-free: only titles are compared, never slide words. A song in the order that
// has no presentation of that name in the playlist is "missing"; a presentation in the playlist
// that no song in the order names is "extra". Matching ignores case, punctuation and "the".

const norm = (s: string): string =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9 ]+/g, ' ')
		.replace(/\bthe\b/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

export interface OrderSong {
	title: string;
	detail?: string;
}

export interface PlaylistCheck {
	missing: string[];
	extra: string[];
	matched: number;
}

/** True when one normalised title holds the other (so "Hymn 12: Great Is Thy Faithfulness" meets "Great Is Thy Faithfulness"). */
const same = (a: string, b: string): boolean =>
	!!a && !!b && (a === b || (a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b)));

export function checkPlaylist(playlist: string[], songs: OrderSong[]): PlaylistCheck {
	const titles = playlist.map(norm);
	const missing: string[] = [];
	let matched = 0;
	const used = new Set<number>();
	for (const s of songs) {
		const keys = [norm(s.title), norm(s.detail ?? '')].filter(Boolean);
		const at = titles.findIndex((t, i) => !used.has(i) && keys.some((k) => same(t, k)));
		if (at >= 0) {
			used.add(at);
			matched++;
		} else missing.push(s.title);
	}
	const extra = playlist.filter((_, i) => !used.has(i));
	return { missing, extra, matched };
}

/** "Sunday's playlist is loaded" line. */
export const loadedText = (name: string, n: number): string =>
	`ProPresenter has the playlist "${name}" loaded, ${n} ${n === 1 ? 'presentation' : 'presentations'}.`;

const list = (xs: string[]): string =>
	xs.slice(0, 4).join(', ') + (xs.length > 4 ? ` and ${xs.length - 4} more` : '');

/** A calm line naming the differences, or '' when there are none. */
export function diffText(c: PlaylistCheck): string {
	const parts: string[] = [];
	if (c.missing.length) parts.push(`not in the playlist yet: ${list(c.missing)}`);
	if (c.extra.length) parts.push(`in the playlist but not in the order: ${list(c.extra)}`);
	return parts.length ? `Playlist and order of worship differ. ${parts.join('; ')}.` : '';
}
