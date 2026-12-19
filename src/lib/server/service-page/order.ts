// The Order tab's part (docs/FEATURE-RULES.md "Service page"): one order for each service on the
// date, as everyone reads it (`orderViews`, over `loadOrder`'s one rule for where an order comes
// from), plus the band's setlists and, for `worship.manage`, the editor's part. Read only. What a
// viewer may not see is cut here, never hidden on the page:
//  - booth cues and "your job" need `live.follow` and an AV side;
//  - the planner's own words, the blocking chart's rows and the documents need `worship.read`;
//  - a song's tempo, links, notes and keys need `band.read`; titles and keys need `service.read`.
import { can, type AnyRole } from '#lib/capabilities.js';
import { SERVICE_KIND_LABELS, type ServiceKind } from '#lib/band.js';
import type { ServiceOrder } from '#lib/content/order.js';
import type { OrderView } from '#lib/order-rows.js';
import { editorKey, minutesOf } from '#lib/service-order-edit.js';
import { type OrderPart, type OrderSetlist, type OrderSong } from '#lib/service-page.js';
import { serviceTime, withAmPm, type JobTone, type ServiceName } from '#lib/team.js';
import { bandOn, listBandServices } from '../band-rota.js';
import { listSetlistMany, playlistsFor, type SetlistRow } from '../band-setlist.js';
import { getHubSettings } from '../hub-settings.js';
import { loadOrder, type OrderPageData } from '../team-order.js';
import { loadThisSunday, type ThisSundayData } from '../team-sundays.js';
import { getMeta } from '../db.js';
import { getUsualOrderFor } from '../order-docs.js';
import type { PageDoc } from '../worship-docs.js';
import { hasAvSide } from './people.js';
import type { ServiceDay, ServiceViewer } from './context.js';
import { orderEditor, targetsOf, type OrderTarget } from './order-editor.js';
import { env } from 'cloudflare:workers';
import { lateChanges } from '../order-alerts.js';
import { musicToSend } from '../music-mail.js';
import { latestMusicSends, musicSendView, type MusicSend } from '../music-sends.js';
import { musicOn, readableOn } from '../music-store.js';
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

/** Cut one service's order down to what this viewer may read. Pure. */
export function trimView(v: OrderView, may: { booth: boolean; files: boolean }): OrderView {
	let order = v.order;
	if (order && !may.booth) order = noCues(order);
	if (order && !may.files) order = noWords(order);
	return {
		...v,
		order,
		mine: may.booth ? v.mine : [],
		docs: may.files ? v.docs : []
	};
}

/** The viewer's own jobs on one service. */
const jobsOn = (team: ThisSundayData, t: OrderTarget): JobTone[] => [
	...new Set(
		(team.rows.find((r) => r.id === t.serviceId)?.groups ?? [])
			.filter((g) => t.special || g.service === t.service)
			.flatMap((g) => g.members.filter((m) => m.you).map((m) => m.tone))
	)
];

/**
 * One order for each service on the date's rows, earliest first. `loadOrder` says which copy wins
 * (shared hub order, plan, file, usual). A special service has its own order or none: it never
 * borrows the usual Sunday's.
 */
export async function orderViews(
	db: D1Database,
	o: OrderPageData,
	team: ThisSundayData,
	day: Pick<ServiceDay, 'rows' | 'date'>
): Promise<OrderView[]> {
	const meta = await getMeta(db);
	const views = await Promise.all(
		targetsOf(day.rows).map(async (t): Promise<OrderView> => {
			const raw = t.special
				? null
				: serviceTime(meta?.setup ?? null, t.service as ServiceName, t.date, false);
			const time = raw ? withAmPm(raw) : null;
			const base = {
				key: editorKey(t.serviceId, t.service),
				serviceId: t.serviceId,
				service: t.service,
				title: t.title,
				time,
				startAt: minutesOf(time),
				byAi: false,
				unplaced: 0,
				changed: '',
				mine: jobsOn(team, t),
				docs: [] as PageDoc[]
			};
			const hub = o.hub[t.serviceId]?.[t.service];
			const planned = (w: NonNullable<OrderPageData['week'][ServiceName]>, docs: PageDoc[]) => ({
				...base,
				from: w.from,
				at: w.receivedAt,
				byAi: w.byAi,
				unplaced: w.unplaced,
				order: w.order,
				docs
			});
			if (t.special) {
				const docs = [
					...new Map([...o.docs.Contemporary, ...o.docs.Traditional].map((d) => [d.id, d])).values()
				];
				if (hub) return { ...base, from: 'hub', at: hub.sharedAt, order: hub.order, docs };
				const w = o.week.Contemporary ?? o.week.Traditional;
				return w && o.special
					? planned(w, docs)
					: { ...base, from: 'none', at: null, order: null, docs };
			}
			if (hub) return { ...base, from: 'hub', at: hub.sharedAt, order: hub.order };
			if (t.service === 'Traditional' || t.service === 'Contemporary') {
				const docs = o.docs[t.service];
				const w = o.week[t.service];
				if (w) return planned(w, docs);
				return {
					...base,
					from: 'usual',
					at: null,
					changed: o.changed[t.service]?.note ?? '',
					order: o.usual[t.service],
					docs
				};
			}
			const usual = await getUsualOrderFor(db, t.service as ServiceName);
			return { ...base, from: usual ? 'usual' : 'none', at: null, order: usual };
		})
	);
	return views.sort((a, b) => (a.startAt ?? 24 * 60) - (b.startAt ?? 24 * 60));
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

/** Booth cues: the booth's own readers, and a guardian looking at a child's hub. */
const boothReads = (v: ServiceViewer) =>
	v.acting
		? can(v.roles as AnyRole[], 'team.enter')
		: can(v.roles as AnyRole[], 'live.follow') && hasAvSide(v.roles as AnyRole[]);
const filesRead = (v: ServiceViewer) => v.acting || can(v.roles as AnyRole[], 'worship.read');

/** The date's orders as this viewer reads them: the service page, its print sheet and the live page. */
export async function dayOrders(
	db: D1Database,
	viewer: ServiceViewer,
	day: Pick<ServiceDay, 'rows' | 'date' | 'today'>
): Promise<OrderView[]> {
	const may = { booth: boothReads(viewer), files: filesRead(viewer) };
	const name = may.booth ? viewer.rota || NOBODY : NOBODY;
	// One date only (`exact`): a result for another day is "no service", never the next one.
	const team = await loadThisSunday(db, name, day.date, { exact: true });
	const order = await loadOrder(db, name, day.today, { ...team, date: day.date });
	return (await orderViews(db, order, team, day)).map((v) => trimView(v, may));
}

/**
 * The music of the date's services, only those this person may open (`readableOn`). A leader has the
 * working copy's; everyone else what is on an order that has been shown. Not read: nothing is said.
 */
async function dayMusic(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay,
	manage: boolean
): Promise<Pick<OrderPart, 'music' | 'musicSends'>> {
	try {
		const [on, open, sends] = await Promise.all([
			musicOn(db, day.rows, manage),
			readableOn(db, viewer, targetsOf(day.rows)),
			manage && day.date >= day.today
				? latestMusicSends(db, day.date)
				: new Map<string, MusicSend>()
		]);
		const musicSends = await Promise.all(
			[...sends].map(
				async ([key, s]) => [key, musicSendView(s, (await musicToSend(db, s)).sig)] as const
			)
		);
		return {
			music: Object.fromEntries([...on].filter(([key]) => open.has(key))),
			musicSends: Object.fromEntries(musicSends)
		};
	} catch (e) {
		console.error('[music] not read', (e as Error).name);
		return { music: {}, musicSends: {} };
	}
}

export async function orderPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay
): Promise<OrderPart | null> {
	const roles = viewer.roles as AnyRole[];
	if (!day.rows.length) return null;
	const detail = can(roles, 'band.read');
	const booth = boothReads(viewer);
	const manage = can(roles, 'worship.manage') && !viewer.acting;
	const [setlists, views, editor, late, music, musicMail] = await Promise.all([
		setlistsFor(db, viewer, day.date, detail),
		dayOrders(db, viewer, day),
		// The editor for `worship.manage` (slice 8); null for everyone else, so nobody else gets a
		// working copy in their data.
		manage
			? orderMailState(db, mailEnv()).then((mail) => orderEditor(db, viewer, day, mail))
			: Promise.resolve(null),
		lateChanges(
			db,
			day.date,
			{ person: viewer.person, acting: viewer.acting, leads: manage },
			day.today
		).catch(() => ({})),
		dayMusic(db, viewer, day, manage),
		manage ? orderMailState(db, mailEnv(), 'music') : null
	]);
	const songs = setlists.length > 0 && (detail || !booth);
	return {
		views,
		booth,
		songs,
		setlists: songs ? setlists : [],
		editor,
		late,
		...music,
		musicOn: !!musicMail?.on,
		history: manage
	};
}
