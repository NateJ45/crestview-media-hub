// The Order tab's part (docs/SERVICE-PAGE-PLAN.md section 6, slice 2): the same run of service the
// old order page draws (`loadOrder`), for the date and the viewer, plus the band's setlists for
// the date. Read only. What a viewer may not see is cut here, never hidden on the page:
//  - booth cues need `live.follow` and an AV side; without them every cue is empty and the team
//    shows first names with nothing marked as yours (the worship reading);
//  - the planner's own words, the blocking chart and the documents need `worship.read`;
//  - a song's tempo, links, notes and keys need `band.read`; titles and keys need `service.read`.
import { can, type AnyRole } from '#lib/capabilities.js';
import { SERVICE_KIND_LABELS, type ServiceKind } from '#lib/band.js';
import type { ServiceOrder } from '#lib/content/order.js';
import {
	displayNames,
	type OrderPart,
	type OrderSetlist,
	type OrderSong
} from '#lib/service-page.js';
import type { ServiceName } from '#lib/team.js';
import { bandOn, listBandServices } from '../band-rota.js';
import { listSetlistMany, playlistsFor, type SetlistRow } from '../band-setlist.js';
import { getHubSettings } from '../hub-settings.js';
import { loadOrder, type OrderPageData } from '../team-order.js';
import { loadThisSunday, type TeamMember } from '../team-sundays.js';
import type { ServiceDay, ServiceViewer } from './context.js';
import { orderEditor } from './order-editor.js';
import { env } from 'cloudflare:workers';
import { orderMailState, type OrderMailEnv } from '../order-mail.js';

/** The mail secrets, or none where the platform is not there (a spec, a prerender). */
function mailEnv(): OrderMailEnv {
	try {
		return {
			MAIL_API_KEY: env.MAIL_API_KEY,
			MAIL_FROM: env.MAIL_FROM,
			MAIL_TEST_TO: env.MAIL_TEST_TO,
			MAIL_ORDER: env.MAIL_ORDER
		};
	} catch {
		return {};
	}
}
import { hasAvSide } from './people.js';

/** Matches no rota name, so no seat is marked as the viewer's own (worship-view.ts has the same). */
const NOBODY = '\u0000worship';

const KIND_SERVICE: Record<string, ServiceName | undefined> = {
	cont: 'Contemporary',
	trad: 'Traditional'
};

const noCues = (o: ServiceOrder): ServiceOrder => ({
	...o,
	sections: o.sections.map((s) => ({
		...s,
		items: s.items.map((i) => ({ ...i, cues: {} }))
	}))
});

const noWords = (o: ServiceOrder): ServiceOrder => ({
	...o,
	sections: o.sections.map((s) => ({
		...s,
		items: s.items.map(({ words: _w, chart: _c, ...i }) => i)
	}))
});

/** Cut an order page's data down to what this viewer may read. Pure. */
export function trimOrder(
	o: OrderPageData,
	v: { booth: boolean; files: boolean; acting: boolean }
): OrderPageData {
	const names = displayNames(
		Object.values(o.teams).flatMap((t) => (t ?? []).map((m) => m.name)),
		(p) => p
	);
	const clean = (team: TeamMember[] | null): TeamMember[] | null =>
		team &&
		team.map((m) => ({
			...m,
			name: m.needed ? '' : (names.get(m.name) ?? m.name),
			you: v.booth && m.you,
			confirmed: v.booth && m.confirmed
		}));
	const out: OrderPageData = {
		...o,
		teams: { Traditional: clean(o.teams.Traditional), Contemporary: clean(o.teams.Contemporary) },
		served: v.booth ? o.served : [],
		mine: v.booth ? o.mine : []
	};
	if (!v.booth) {
		out.usual = {
			Traditional: noCues(o.usual.Traditional),
			Contemporary: noCues(o.usual.Contemporary)
		};
		out.week = Object.fromEntries(
			Object.entries(o.week).map(([s, w]) => [s, { ...w!, order: noCues(w!.order) }])
		);
		out.hub = Object.fromEntries(
			Object.entries(o.hub).map(([id, by]) => [
				id,
				Object.fromEntries(
					Object.entries(by).map(([s, h]) => [s, { ...h, order: noCues(h.order) }])
				)
			])
		);
	}
	if (!v.files || v.acting) {
		// A guardian looking at a child's hub never gets the planner's Word file either.
		out.blocking = null;
	}
	if (!v.files) {
		out.docs = { Traditional: [], Contemporary: [] };
		out.week = Object.fromEntries(
			Object.entries(out.week).map(([s, w]) => [s, { ...w!, order: noWords(w!.order) }])
		);
	}
	return out;
}

/** A band service's words: "Contemporary", "Traditional", or a special's own name. */
const labelOf = (kind: ServiceKind, name: string) =>
	kind === 'special' && name ? name : SERVICE_KIND_LABELS[kind];

const songOf = (r: SetlistRow, detail: boolean): OrderSong => ({
	id: r.id,
	title: r.title,
	songKey: r.songKey,
	detail: detail
		? {
				bpm: r.bpm,
				chartUrl: r.chartUrl,
				recordingUrl: r.recordingUrl,
				origKey: r.origKey,
				notes: r.notes,
				keys: r.keys.map((k) => ({ first: k.first, songKey: k.songKey, mine: k.mine })),
				myKey: r.myKey
			}
		: null
});

/** The date's setlists, one `IN (...)` read whatever the number of services. */
async function setlistsFor(
	db: D1Database,
	viewer: ServiceViewer,
	date: string,
	detail: boolean
): Promise<OrderSetlist[]> {
	try {
		if (!bandOn(await getHubSettings(db))) return [];
		const services = (await listBandServices(db, date, date)).filter((s) => s.needed);
		if (!services.length) return [];
		const keys = services.map((s) => s.key);
		const [lists, playlists] = await Promise.all([
			listSetlistMany(db, keys, detail ? viewer.person : ''),
			playlistsFor(db, keys)
		]);
		return services.flatMap((s) => {
			const songs = lists.get(s.key) ?? [];
			const playlistUrl = playlists.get(s.key) ?? '';
			return songs.length || playlistUrl
				? [
						{
							key: s.key,
							label: labelOf(s.kind, s.name),
							service: KIND_SERVICE[s.kind] ?? null,
							songs: songs.map((r) => songOf(r, detail)),
							playlistUrl
						}
					]
				: [];
		});
	} catch {
		return [];
	}
}

export async function orderPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay
): Promise<OrderPart | null> {
	const roles = viewer.roles as AnyRole[];
	if (!day.rows.length) return null;
	// A guardian looking at a child's hub reads the order as the old page showed it: the child's
	// cues and the planner's words, read only, but never the Word file (`trimOrder`).
	const booth = viewer.acting
		? can(roles, 'team.enter')
		: can(roles, 'live.follow') && hasAvSide(roles);
	const files = viewer.acting || can(roles, 'worship.read');
	const detail = can(roles, 'band.read');
	const [setlists, order, editor] = await Promise.all([
		setlistsFor(db, viewer, day.date, detail),
		// One date only (`exact`): no 62-day read. The old page's rule: a result for another day
		// is "no service", never the next one.
		loadThisSunday(db, booth ? viewer.rota || NOBODY : NOBODY, day.date, { exact: true }).then(
			(t) =>
				loadOrder(db, booth ? viewer.rota || NOBODY : NOBODY, day.today, { ...t, date: day.date })
		),
		// The editor for `worship.manage` (slice 8); null for everyone else, so nobody else gets a
		// working copy in their data.
		can(roles, 'worship.manage') && !viewer.acting
			? orderMailState(db, mailEnv()).then((mail) => orderEditor(db, viewer, day, mail))
			: Promise.resolve(null)
	]);
	const songs = setlists.length > 0 && (detail || !booth);
	return {
		order: trimOrder(order, { booth, files, acting: viewer.acting }),
		booth,
		songs,
		setlists: songs ? setlists : [],
		editor
	};
}
