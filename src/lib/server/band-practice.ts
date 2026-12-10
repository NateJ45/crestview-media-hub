// The band practice page's data (docs/REFERENCE.md "Worship band rota", "Practice page"): for each
// of the next few band Sundays, the setlist in order with key, tempo, links and notes, the Spotify
// playlist, the rehearsal time, the sermon series and the readings the hub already holds. Read only
// and composed from other modules, so it names no `band_*` table itself. Never lyrics or chords:
// links and plain notes only. Never throws on the extras (a missing theme or reading is a gap).
import { SERVICE_KIND_LABELS, type ServiceKind } from '#lib/band.js';
import { rehearsalWords, type Rehearsal, type RunItem } from '#lib/band-rehearsal.js';
import { seriesState } from '#lib/prep.js';
import { listBandServices } from './band-rota.js';
import { rehearsalResponses, rehearsalsFor } from './band-rehearsal.js';
import { learnedFor, listSetlist, playlistsFor, type SetlistRow } from './band-setlist.js';
import { sundayReadingRefs } from './faith.js';
import { listSeries } from './prep.js';

export interface PracticeSong extends SetlistRow {
	/** The band key differs from the recording's key (both given). */
	keyDiffers: boolean;
}

export interface PracticeDay {
	key: string;
	date: string;
	label: string;
	kind: ServiceKind;
	/** The rehearsal in words: the structured one when a leader set it, else the service's text. */
	rehearsalAt: string;
	/** The structured rehearsal with its run order, and the viewer's answer ('' = not yet). */
	rehearsal: { when: Rehearsal; items: RunItem[]; answer: '' | 'yes' | 'no' } | null;
	callTime: string;
	playlistUrl: string;
	theme: string;
	readings: string[];
	songs: PracticeSong[];
	learned: { mine: boolean; count: number };
	/** The viewer holds a seat on this service. */
	mySeat: boolean;
}

export const keyDiffers = (songKey: string, origKey: string) =>
	!!songKey && !!origKey && songKey !== origKey;

/** The next band Sundays (services that need a band) with everything for practising. */
export async function practiceDays(
	db: D1Database,
	i: { from: string; to: string; viewer: string; max?: number }
): Promise<PracticeDay[]> {
	const services = (await listBandServices(db, i.from, i.to)).filter((s) => s.needed);
	const shown = services.slice(0, i.max ?? 4);
	const keys = shown.map((s) => s.key);
	const [rehearsals, answers] = await Promise.all([
		rehearsalsFor(db, keys),
		rehearsalResponses(db, keys, i.viewer, false)
	]);
	const [lists, playlists, learned, series] = await Promise.all([
		Promise.all(shown.map((s) => listSetlist(db, s.key, i.viewer))),
		playlistsFor(db, keys),
		learnedFor(db, keys, i.viewer),
		listSeries(db).catch(() => [])
	]);
	const dates = [...new Set(shown.map((s) => s.date))];
	const refs = new Map(
		await Promise.all(
			dates.map(async (d) => [d, await sundayReadingRefs(db, d).catch(() => [])] as const)
		)
	);
	return shown.map((s, n) => {
		const live = series.find(
			(x) => s.date >= x.firstSunday && s.date <= x.lastSunday && seriesState(x, s.date) !== 'past'
		);
		const l = learned.get(s.key);
		return {
			key: s.key,
			date: s.date,
			label: s.kind === 'special' && s.name ? s.name : SERVICE_KIND_LABELS[s.kind],
			kind: s.kind,
			rehearsalAt: rehearsals.has(s.key)
				? rehearsalWords(rehearsals.get(s.key)!.rehearsal)
				: s.rehearsalAt,
			rehearsal: rehearsals.has(s.key)
				? {
						when: rehearsals.get(s.key)!.rehearsal,
						items: rehearsals.get(s.key)!.items,
						answer: answers.get(s.key)?.mine ?? ''
					}
				: null,
			callTime: s.callTime,
			playlistUrl: playlists.get(s.key) ?? '',
			theme: live?.title ?? '',
			readings: refs.get(s.date) ?? [],
			songs: lists[n].map((r) => ({ ...r, keyDiffers: keyDiffers(r.songKey, r.origKey) })),
			learned: { mine: l?.mine ?? false, count: l?.names.length ?? 0 },
			mySeat: s.seats.some((x) => x.person === i.viewer)
		};
	});
}
