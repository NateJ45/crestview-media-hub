// The band's setlist for the Sunday on AV's This Sunday page (docs/REFERENCE.md "Worship band
// rota", "This Sunday"). Read only, titles and keys only: no names, no links, no tempo. Empty while
// the hub setting `bandRota` is off and when no service that day has a list, so the page draws
// nothing. It touches no band table itself and never throws.
import { SERVICE_KIND_LABELS, type ServiceKind } from '#lib/band.js';
import { bandOn, listBandServices } from './band-rota.js';
import { listSetlist } from './band-setlist.js';
import { getHubSettings } from './hub-settings.js';

export interface BandSetlistDay {
	/** "Contemporary", "Traditional" or a special service's own name. */
	label: string;
	songs: { title: string; songKey: string }[];
}

const labelOf = (kind: ServiceKind, name: string) =>
	kind === 'special' && name ? name : SERVICE_KIND_LABELS[kind];

export async function bandSetlistFor(
	db: D1Database,
	date: string | null | undefined
): Promise<BandSetlistDay[]> {
	const day = (date ?? '').slice(0, 10);
	if (!day) return [];
	try {
		if (!bandOn(await getHubSettings(db))) return [];
		const services = (await listBandServices(db, day, day)).filter((s) => s.needed);
		const lists = await Promise.all(services.map((s) => listSetlist(db, s.key)));
		return services.flatMap((s, i) =>
			lists[i].length
				? [
						{
							label: labelOf(s.kind, s.name),
							songs: lists[i].map((r) => ({ title: r.title, songKey: r.songKey }))
						}
					]
				: []
		);
	} catch {
		return [];
	}
}
