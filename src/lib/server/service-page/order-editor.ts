// The order editor's data (docs/SERVICE-PAGE-PLAN.md section 4, slice 8): for each service on the
// date, the working copy and its version (editors only, `worship.manage`), where "Plan this order"
// could start from, the band's setlist beside it, the hub's song list and first names to suggest
// for who leads. Never on a past date, never while a guardian looks at a child's hub. Nothing is
// created here: a row is made only by "Plan this order" (`order-actions.ts`).
import { can, type AnyRole } from '#lib/capabilities.js';
import { serviceName } from '#lib/catalog.js';
import type { Service } from '#lib/rota-types.js';
import { versionSig } from '#lib/order-history.js';
import { planToOrder } from '#lib/planning-center.js';
import { orderJobs } from '#lib/order-doc.js';
import {
	editorKey,
	minutesOf,
	type EditorService,
	type OrderEditorData,
	type StartChoice,
	type StartSource
} from '#lib/service-order-edit.js';
import type { ServiceOrder } from '#lib/content/order.js';
import {
	itemsFromOrder,
	SERVICE_ORDER_LIMITS,
	SPECIAL_SERVICE,
	type OrderSource,
	type ServiceItem
} from '#lib/service-order.js';
import { servicesOn } from '#lib/slots.js';
import { serviceTime, withAmPm, type ServiceName } from '#lib/team.js';
import { weekOrder, type ParsedOrder } from '#lib/worship.js';
import { serviceKey } from '#lib/band.js';
import { bandOn, listBandServices, type BandServiceView } from '../band-rota.js';
import { listSetlistMany } from '../band-setlist.js';
import { addDays, getMeta } from '../db.js';
import { getHubSettings } from '../hub-settings.js';
import { listSongs } from '../licensing.js';
import { getUsualOrderFor } from '../order-docs.js';
import { pcoPlansFor } from '../planning-center.js';
import { lastOrderBefore, serviceOrdersFor } from '../service-orders.js';
import { latestSendsFor, type OrderSend } from '../order-sends.js';
import {
	changedSinceSent,
	orderSig,
	stopWords,
	type EditorSend,
	type OrderMail
} from '#lib/order-send.js';
import { docsForSunday, type WorshipDoc } from '../worship-docs.js';
import { bandFor } from '../order-alerts.js';
import { docFor, editorFile, readAsOrder } from '../order-fill.js';
import type { DocLine } from '#lib/order-from-doc.js';
import { targetsOf, type OrderTarget } from '#lib/order-targets.js';
import type { ServiceDay, ServiceViewer } from './context.js';

export { bandFor, targetsOf, type OrderTarget };

/** A date in words: "December 12". */
const dateWords = (iso: string) =>
	new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface StartOption extends StartChoice {
	/** What the row is made from. Never sent to the page (the action builds it again). */
	items: ServiceItem[];
	/** `service_orders.source` (`blank` is stored as `usual` with no items). */
	stored: OrderSource;
	ref: string;
	/** What the document said, for an order taken from one (order-fill.ts). */
	lines?: DocLine[];
}

/** What a date's files and plans hold, read once for every service on it. */
export interface DateSources {
	docs: WorshipDoc[];
	/** Every order the date can hold: which one a special service's document is for depends on them. */
	targets: OrderTarget[];
	plans: Awaited<ReturnType<typeof pcoPlansFor>>;
}

export async function dateSources(
	db: D1Database,
	date: string,
	targets: OrderTarget[]
): Promise<DateSources> {
	const [all, plans] = await Promise.all([
		docsForSunday(db, date).catch(() => []),
		pcoPlansFor(db, date).catch(() => ({}))
	]);
	return { docs: all, targets, plans };
}

/**
 * Where an order can start from, the first that exists first ("Plan this order" picks it unless the
 * person chooses another): the file that came in, the Planning Center plan, the usual order for
 * that service type, the last one planned for that service type, and empty. Never throws.
 */
export async function startOptions(
	db: D1Database,
	t: OrderTarget,
	src: DateSources
): Promise<StartOption[]> {
	const out: StartOption[] = [];
	const first = !t.special && (t.service === 'Traditional' || t.service === 'Contemporary');
	const s = t.service as ServiceName;
	const [usual, last] = await Promise.all([
		t.special ? Promise.resolve(null) : getUsualOrderFor(db, s).catch(() => null),
		lastOrderBefore(db, t.service, t.date).catch(() => null)
	]);
	const add = (
		source: StartSource,
		label: string,
		detail: string,
		items: ServiceItem[],
		ref = '',
		lines?: DocLine[]
	) =>
		out.push({
			source,
			label,
			detail,
			items,
			count: items.length,
			peek: items.slice(0, 4).map((i) => i.title),
			stored: source === 'blank' ? 'usual' : source,
			ref,
			...(lines ? { lines } : {})
		});
	const found = docFor(t, src.docs, src.targets);
	const doc = found?.doc;
	const read = doc ? await readAsOrder(db, doc, found.chart) : null;
	if (doc && read) {
		const missed = read.left.length || (doc.parsed?.type === 'order' && doc.parsed.unplaced) || 0;
		add(
			'document',
			'The file that came in',
			`Came on ${dateWords(doc.receivedAt)}.` +
				(missed ? ` ${plural(missed, 'line')} could not be placed, check them.` : ''),
			read.items,
			doc.id,
			read.lines
		);
	}
	if (first) {
		const plan = src.plans[s];
		const fromPlan = plan ? planToOrder(plan) : null;
		if (plan && fromPlan) {
			const order = weekOrder(
				s,
				fromPlan,
				null,
				usual ?? { service: s, jobs: orderJobs(s), sections: [] }
			);
			add(
				'plan',
				'The Planning Center plan',
				`Updated ${dateWords(plan.planUpdatedAt)}.`,
				itemsFromLines(order, fromPlan),
				String(plan.planUpdatedAt)
			);
		}
	}
	if (usual) {
		const items = itemsFromOrder(usual);
		if (items.length)
			add('usual', 'The usual order', `${serviceName(t.service)}'s usual order.`, items);
	}
	if (last && last.items.length) {
		const items = last.items
			.filter((i) => !i.archived)
			.map(({ from: _from, ...i }) => ({ ...i, setlistId: null }));
		add(
			'copy',
			last.date === addDays(t.date, -7) ? "Copy last week's" : 'Copy the last one planned',
			`From ${dateWords(last.date)}.`,
			items,
			last.date
		);
	}
	add('blank', 'Start empty', 'Add each item yourself.', []);
	return out;
}

/**
 * A plan's lines as starting items (a file's are order-from-doc.ts): the item's printed name ("Amber Hills") rather
 * than only its heading ("Song of praise"), so a song can be matched to the song list. One
 * section, renamed from the reader's "This Sunday". The cues the reader matched are kept.
 */
export function itemsFromLines(order: ServiceOrder, parsed: ParsedOrder): ServiceItem[] {
	return itemsFromOrder(order).map((item, n) => {
		const named = (parsed.items[n]?.title ?? '').replace(/\s+/g, ' ').trim();
		const title = !named ? item.title : item.kind === 'song' ? named : `${item.title}: ${named}`;
		return {
			...item,
			section: item.section === 'This Sunday' ? 'Worship' : item.section,
			title: title.slice(0, SERVICE_ORDER_LIMITS.title)
		};
	});
}

/** First names from the band's seats on the date, A to Z: the suggestions for who leads. */
function firstNames(bands: readonly BandServiceView[]): string[] {
	const names = new Set<string>();
	for (const b of bands)
		for (const seat of b.seats) {
			const first = seat.person.trim().split(/\s+/)[0];
			if (first) names.add(first);
		}
	return [...names].sort((a, b) => a.localeCompare(b));
}

/** The latest send as the editor shows it: never the people's keys, only the count. */
function sendState(
	send: OrderSend | undefined,
	working: readonly ServiceItem[]
): EditorSend | null {
	if (!send) return null;
	return {
		id: send.id,
		at: send.at,
		recipients: send.recipients,
		by: send.by.trim().split(/\s+/)[0] ?? '',
		state: send.stoppedAt
			? 'stopped'
			: send.doneAt
				? 'sent'
				: send.startedAt
					? 'sending'
					: 'waiting',
		reason: send.stoppedAt ? stopWords(send.stopReason) : null,
		test: send.test,
		changedSince: changedSinceSent(send.items, working),
		sig: orderSig(send.items)
	};
}

export async function orderEditor(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay,
	/** Whether the hub can email the order, and test mode (order-mail.ts orderMailState). */
	mail: OrderMail = { on: false, test: false, off: 'sender' }
): Promise<OrderEditorData | null> {
	const roles = viewer.roles as AnyRole[];
	if (viewer.acting || !can(roles, 'worship.manage') || day.date < day.today) return null;
	const targets = targetsOf(day.rows);
	if (!targets.length) return null;
	const [meta, settings, rows, songs, src, sends] = await Promise.all([
		getMeta(db),
		getHubSettings(db),
		serviceOrdersFor(
			db,
			day.rows.map((r) => r.id)
		),
		listSongs(db).catch(() => []),
		dateSources(db, day.date, targets),
		latestSendsFor(
			db,
			day.rows.map((r) => r.id)
		).catch(() => new Map<string, OrderSend>())
	]);
	const bands = bandOn(settings)
		? await listBandServices(db, day.date, day.date).catch(() => [])
		: [];
	const bandKeys = targets.map((t) => bandFor(t, bands)?.key).filter((k): k is string => !!k);
	const setlists = bandKeys.length ? await listSetlistMany(db, bandKeys, '') : new Map();
	const services: EditorService[] = await Promise.all(
		targets.map(async (t) => {
			const row = rows.find(
				(r) => r.serviceId === t.serviceId && r.service === t.service && !r.archivedAt
			);
			const band = bandFor(t, bands);
			const time = t.special
				? null
				: serviceTime(meta?.setup ?? null, t.service as ServiceName, t.date, false);
			const words = time ? withAmPm(time) : null;
			// Where it could start from matters only before it is started.
			const starts = row ? [] : await startOptions(db, t, src);
			return {
				key: editorKey(t.serviceId, t.service),
				serviceId: t.serviceId,
				service: t.service,
				title: t.title,
				time: words,
				startAt: minutesOf(words),
				bandKey: band?.key ?? null,
				setlist: band
					? (setlists.get(band.key) ?? []).map(
							(s: { id: number; title: string; songKey: string }) => ({
								id: s.id,
								title: s.title,
								songKey: s.songKey
							})
						)
					: [],
				order: row
					? {
							items: row.items,
							version: row.version,
							sharedAt: row.sharedAt,
							changedSinceShared: !!row.shared && versionSig(row.shared) !== versionSig(row.items),
							source: row.source,
							updatedAt: row.updatedAt,
							updatedBy: row.updatedBy.trim().split(/\s+/)[0] ?? ''
						}
					: null,
				starts: starts.map(({ items: _i, stored: _s, ref: _r, lines: _l, ...c }) => c),
				file: row
					? await editorFile(db, row, docFor(t, src.docs, targets), src.docs).catch(() => null)
					: null,
				send: row ? sendState(sends.get(editorKey(t.serviceId, t.service)), row.items) : null
			};
		})
	);
	// Earliest first; a service with no time (a special) after the timed ones.
	services.sort((a, b) => (a.startAt ?? 24 * 60) - (b.startAt ?? 24 * 60));
	return {
		services,
		songs: songs.filter((s) => !s.archivedAt).map((s) => ({ id: s.id, title: s.title })),
		people: firstNames(bands),
		setlistEdit: can(roles, 'band.manage'),
		mail
	};
}
