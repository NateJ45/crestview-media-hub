// The order editor's actions (docs/SERVICE-PAGE-PLAN.md section 4, slice 8): start an order, save
// the working copy, show it on the page or take it off, start again, have an item in another service
// of the day too (`twin`), read the history and put a version back, and put a song on the band's setlist. Every one asks `worship.manage` on the server; the setlist also asks `band.manage`.
// Each write goes through the one writer (`service-orders.ts`, guarded by `version`) or, for the
// setlist, `saveSetlistRow`. The send (slice 9) is `order-send-actions.ts`: a press of Send only
// stores a row for the pull, behind a review that shows who will get it.
//
// The logic is `applyOrderAction` (pure of the request, so the specs call it directly); the route
// spreads `orderActions` beside the other parts' actions.
import { error, fail } from '@sveltejs/kit';
import type { Actions } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { ACTING_ROLE, can, type AnyRole } from '#lib/capabilities.js';
import { applyDocChanges } from '#lib/order-from-doc.js';
import { changesBetween, versionSig, type OrderHistory } from '#lib/order-history.js';
import { copyTwin, followTwins, twinIdFor, twinIn } from '#lib/order-twins.js';
import { setlistIdsOf, songKeyOf, staleWords, type ServiceItem } from '#lib/service-order.js';
import { editorKey, lengthWords, liveItems, type StartSource } from '#lib/service-order-edit.js';
import { actingRefusal, requireCan } from '../guards.js';
import { markSeen, orderShown } from '../order-alerts.js';
import {
	compareWithDoc,
	docFor,
	dropLine,
	finishChanges,
	orderDocsRow,
	settleWithDoc
} from '../order-fill.js';
import { clearItemMusic } from '../music-store.js';
import { personKey } from '../person-key.js';
import { docsForSunday } from '../worship-docs.js';
import { bandOn, listBandServices } from '../band-rota.js';
import { saveSetlistRow, setlistKeys } from '../band-setlist.js';
import { servicesInRange, todayIso } from '../db.js';
import { getHubSettings } from '../hub-settings.js';
import {
	archiveServiceOrder,
	getServiceOrder,
	restoreServiceOrder,
	saveServiceOrder,
	serviceOrderHistory,
	shareServiceOrder,
	startServiceOrder,
	unshareServiceOrder,
	type OrderWrite
} from '../service-orders.js';
import { bandFor, dateSources, startOptions, targetsOf, type OrderTarget } from './order-editor.js';
import {
	applySendAction,
	sendInputOf,
	type SendEnv,
	type SendInput
} from './order-send-actions.js';

export type OrderActionInput =
	| { kind: 'start'; date: string; serviceId: string; service: string; source: StartSource }
	| {
			kind: 'save';
			date: string;
			serviceId: string;
			service: string;
			items: unknown;
			version: number;
	  }
	| {
			kind: 'share' | 'unshare' | 'restart';
			date: string;
			serviceId: string;
			service: string;
			version: number;
	  }
	| {
			/** Have one item in another service of the day as well, or take it out of that one. */
			kind: 'twin';
			date: string;
			serviceId: string;
			service: string;
			version: number;
			itemId: string;
			/** `editorKey` of the other order. */
			other: string;
			on: boolean;
	  }
	| { kind: 'history'; date: string; serviceId: string; service: string }
	| {
			/** A newer document's differences: use these, or keep what is here. */
			kind: 'doc';
			date: string;
			serviceId: string;
			service: string;
			version: number;
			docId: string;
			keys: string[];
			use: boolean;
	  }
	| {
			/** Leave a line that could not be placed out, or have it wait again. */
			kind: 'line';
			date: string;
			serviceId: string;
			service: string;
			lineId: string;
			out: boolean;
	  }
	| {
			kind: 'restore';
			date: string;
			serviceId: string;
			service: string;
			version: number;
			historyId: number;
	  }
	| {
			kind: 'setlist';
			date: string;
			serviceId: string;
			service: string;
			title: string;
			songKey: string;
	  };

/** What the editor needs back to carry on: the new version, or the newer copy on a stale save. */
export type OrderActionOutcome =
	| {
			ok: true;
			message: string;
			version?: number;
			sharedAt?: string | null;
			items?: ServiceItem[];
			setlistId?: number;
			/** Another service's order changed with it, so the page reads its data again. */
			others?: boolean;
			history?: OrderHistory;
	  }
	| {
			ok: false;
			status: 400 | 404 | 409;
			message: string;
			problems?: Record<string, Record<string, string>>;
			/** A stale save: whose copy is newer, so the editor can load it on the person's say-so. */
			stale?: { version: number; items: ServiceItem[]; sharedAt: string | null };
	  };

const NOT_FOUND = { ok: false, status: 404, message: 'Not found' } as const;

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

function outcome(r: OrderWrite, message: string, now?: Date): OrderActionOutcome {
	if (r.ok)
		return {
			ok: true,
			message,
			version: r.row.version,
			sharedAt: r.row.sharedAt,
			items: r.row.items
		};
	if (r.problem === 'invalid')
		return { ok: false, status: 400, message: r.message, problems: r.problems };
	if (r.problem === 'stale')
		return {
			ok: false,
			status: 409,
			message: staleWords(first(r.by), r.at, now),
			stale: { version: r.current.version, items: r.current.items, sharedAt: r.current.sharedAt }
		};
	if (r.problem === 'exists')
		return {
			ok: false,
			status: 409,
			message: 'Someone started this order a moment ago. Reload to see it.'
		};
	return { ok: false, status: 409, message: 'This order is not there any more. Reload the page.' };
}

/**
 * A page left open since before items had a place sends none: what is stored stays. Today's page
 * always sends one it was given or changed, empty when it was cleared.
 */
export function keepPlaces(items: unknown, had: readonly ServiceItem[]): unknown {
	if (!Array.isArray(items)) return items;
	const where = new Map(had.filter((i) => i.where).map((i) => [i.id, i.where]));
	return items.map((i) =>
		i && typeof i === 'object' && !('where' in i) && where.has(i.id)
			? { ...i, where: where.get(i.id) }
			: i
	);
}

/** Every order on the form's date, when it is a date. */
async function targetsFor(db: D1Database, date: string): Promise<OrderTarget[]> {
	return /^\d{4}-\d{2}-\d{2}$/.test(date) ? targetsOf(await servicesInRange(db, date, date)) : [];
}

/** After a save: the same items in the day's other services take what changed. Best effort, once. */
async function followOthers(
	db: D1Database,
	others: readonly OrderTarget[],
	was: readonly ServiceItem[],
	now: readonly ServiceItem[],
	by: string,
	at?: Date
): Promise<boolean> {
	if (!now.some((i) => i.twin)) return false;
	let any = false;
	for (const o of others) {
		// A leader saving the other order in the same second wins once; then this follows theirs.
		for (let tries = 0; tries < 2; tries++) {
			const row = await getServiceOrder(db, o.serviceId, o.service);
			const items = row && !row.archivedAt ? followTwins(was, now, row.items) : null;
			if (!row || !items) break;
			const r = await saveServiceOrder(
				db,
				{ serviceId: o.serviceId, service: o.service, items, expectedVersion: row.version, by },
				at
			);
			if (r.ok) any = true;
			if (r.ok || r.problem !== 'stale') break;
		}
	}
	return any;
}

/** The history as the panel draws it: what each change did, against the one before it. */
async function historyOf(db: D1Database, t: OrderTarget): Promise<OrderHistory> {
	const [row, all] = await Promise.all([
		getServiceOrder(db, t.serviceId, t.service),
		serviceOrderHistory(db, t.serviceId, t.service)
	]);
	const keys = await setlistKeys(db, [...new Set(all.flatMap((h) => setlistIdsOf(h.items)))]);
	const now = row && !row.archivedAt ? versionSig(row.items) : null;
	return {
		version: row?.version ?? 0,
		entries: all.map((h, n) => ({
			id: h.id,
			kind: h.kind,
			by: first(h.by),
			at: h.at,
			changes:
				(h.kind === 'save' || h.kind === 'restore') && all[n + 1]
					? changesBetween(all[n + 1].items, h.items)
					: [],
			lines: liveItems(h.items).map((i) => ({
				title: i.title,
				key: i.kind === 'song' ? songKeyOf(i, keys) : '',
				length: lengthWords(i.length)
			})),
			current: versionSig(h.items) === now
		}))
	};
}

/**
 * Runs one editor action for this person. Someone without `worship.manage`, or naming an order
 * that is not on a date still to come, gets the same plain 404 as anyone else.
 */
export async function applyOrderAction(
	db: D1Database,
	roles: readonly AnyRole[],
	by: string,
	i: OrderActionInput,
	/** `person`: who is asking, by key, so they are not told about their own change. */
	opts: { today?: string; now?: Date; person?: string } = {}
): Promise<OrderActionOutcome> {
	if (!can(roles as AnyRole[], 'worship.manage')) return NOT_FOUND;
	const today = opts.today ?? todayIso();
	const targets = await targetsFor(db, i.date);
	const t = targets.find((x) => x.serviceId === i.serviceId && x.service === i.service);
	if (!t) return NOT_FOUND;
	// A past day's history can be read; nothing about a past day changes.
	if (i.kind === 'history') return { ok: true, message: '', history: await historyOf(db, t) };
	if (i.date < today) return NOT_FOUND;
	const others = targets.filter((x) => x !== t);
	const ids = { serviceId: t.serviceId, service: t.service, by };
	switch (i.kind) {
		case 'start': {
			const options = await startOptions(db, t, await dateSources(db, t.date, targets));
			const pick = options.find((o) => o.source === i.source);
			if (!pick)
				return { ok: false, status: 400, message: 'That is not there to start from any more.' };
			const r = await startServiceOrder(
				db,
				{ ...ids, items: pick.items, source: pick.stored, sourceRef: pick.ref },
				opts.now
			);
			// Every document that has come so far is dealt with: only a newer one is compared.
			if (r.ok)
				await settleWithDoc(
					db,
					t,
					{
						docId: options.find((o) => o.source === 'document')?.ref ?? '',
						base: pick.lines ?? null,
						by
					},
					opts.now
				);
			return outcome(r, 'Started.', opts.now);
		}
		case 'save': {
			const was = await getServiceOrder(db, t.serviceId, t.service);
			const r = await saveServiceOrder(
				db,
				{ ...ids, items: keepPlaces(i.items, was?.items ?? []), expectedVersion: i.version },
				opts.now
			);
			const out = outcome(r, 'Saved.', opts.now);
			if (!r.ok || !out.ok || !was || !others.length) return out;
			const followed = await followOthers(db, others, was.items, r.row.items, by, opts.now);
			return followed ? { ...out, others: true } : out;
		}
		case 'twin': {
			const o = others.find((x) => editorKey(x.serviceId, x.service) === i.other);
			if (!o) return NOT_FOUND;
			const [row, there] = await Promise.all([
				getServiceOrder(db, t.serviceId, t.service),
				getServiceOrder(db, o.serviceId, o.service)
			]);
			const item = row && !row.archivedAt ? row.items.find((x) => x.id === i.itemId) : null;
			if (!row || !item || item.archived) return NOT_FOUND;
			if (row.version !== i.version)
				return outcome(
					{ ok: false, problem: 'stale', by: row.updatedBy, at: row.updatedAt, current: row },
					'',
					opts.now
				);
			if (!there || there.archivedAt)
				return { ok: false, status: 400, message: `Start the ${o.title} order first.` };
			// Made from the item itself, so trying again after half of it saved finds the same copy.
			const twin = item.twin ?? twinIdFor(t, item.id);
			const at = twinIn(there.items, twin);
			const same = { ok: true as const, message: '', version: row.version, others: true };
			if (i.on === !!at && (item.twin || !at)) return same;
			const to = { serviceId: o.serviceId, service: o.service, expectedVersion: there.version, by };
			if (!i.on) {
				const items = there.items.map((x) => (x.id === at!.id ? { ...x, archived: true } : x));
				const r = await saveServiceOrder(db, { ...to, items }, opts.now);
				return r.ok
					? { ...same, message: `Taken out of the ${o.title} order.` }
					: outcome(r, '', opts.now);
			}
			// The copy goes in first: if this order's own save then fails, the other simply has the item.
			if (!at) {
				const keys = await setlistKeys(db, setlistIdsOf([item]));
				const items = copyTwin(
					row.items,
					{ ...item, twin },
					there.items,
					item.kind === 'song' ? songKeyOf(item, keys) : ''
				);
				const put = await saveServiceOrder(db, { ...to, items }, opts.now);
				if (!put.ok)
					return {
						ok: false,
						status: 409,
						message:
							put.problem === 'invalid'
								? put.message
								: 'The other order changed a moment ago. Try again.'
					};
			}
			const message = `In the ${o.title} order too.`;
			if (item.twin) return { ...same, message };
			const mine = await saveServiceOrder(
				db,
				{
					...ids,
					items: row.items.map((x) => (x.id === item.id ? { ...x, twin } : x)),
					expectedVersion: row.version
				},
				opts.now
			);
			const out = outcome(mine, message, opts.now);
			return out.ok ? { ...out, others: true } : out;
		}
		case 'restore':
			return outcome(
				await restoreServiceOrder(
					db,
					{ ...ids, historyId: i.historyId, expectedVersion: i.version },
					opts.now
				),
				'That version is back.',
				opts.now
			);
		case 'share': {
			const r = await shareServiceOrder(db, { ...ids, expectedVersion: i.version }, opts.now);
			if (r.ok) await orderShown(db, t, opts.person ?? by, opts.now);
			return outcome(r, 'It is on the page now.', opts.now);
		}
		case 'line':
			await dropLine(db, t, i.lineId, i.out);
			return { ok: true, message: i.out ? 'Left out.' : 'Waiting beside the order again.' };
		case 'doc': {
			const row = await getServiceOrder(db, t.serviceId, t.service);
			if (!row || row.archivedAt) return outcome({ ok: false, problem: 'not-found' }, '');
			const found = docFor(t, await docsForSunday(db, t.date), targets);
			const c = await compareWithDoc(
				db,
				row,
				await orderDocsRow(db, t.serviceId, t.service),
				found
			);
			const picked = c?.doc.id === i.docId ? c.changes.filter((x) => i.keys.includes(x.key)) : [];
			if (!c || !picked.length)
				return {
					ok: false,
					status: 409,
					message: 'The document or the order has moved on since. Reload the page to see it now.'
				};
			const keys = picked.map((x) => x.key);
			if (!i.use) {
				await finishChanges(db, t, c, keys, by, opts.now);
				return { ok: true, message: 'Kept as it is here.' };
			}
			const r = await saveServiceOrder(
				db,
				{ ...ids, items: applyDocChanges(row.items, picked), expectedVersion: i.version },
				opts.now
			);
			const out = outcome(r, 'Taken from the document.', opts.now);
			if (!r.ok || !out.ok) return out;
			await finishChanges(db, t, c, keys, by, opts.now);
			const followed = await followOthers(db, others, row.items, r.row.items, by, opts.now);
			return followed ? { ...out, others: true } : out;
		}
		case 'unshare':
			return outcome(
				await unshareServiceOrder(db, { ...ids, expectedVersion: i.version }, opts.now),
				'Taken off the page. Everyone sees the file or the usual order again.',
				opts.now
			);
		case 'restart': {
			const row = await getServiceOrder(db, t.serviceId, t.service);
			const r = await archiveServiceOrder(db, { ...ids, expectedVersion: i.version }, opts.now);
			// Its items are gone, and their ids come round again: the music comes off them too.
			if (r.ok && row) await clearItemMusic(db, t, row.items, others, opts.now);
			return outcome(r, 'Put away. Choose where to start again.', opts.now);
		}
		case 'setlist': {
			// The band's setlist has one writer and its own capability: never written without it.
			if (!can(roles as AnyRole[], 'band.manage')) return NOT_FOUND;
			if (!bandOn(await getHubSettings(db))) return NOT_FOUND;
			const band = bandFor(t, await listBandServices(db, t.date, t.date));
			if (!band)
				return { ok: false, status: 400, message: 'The band is not playing this service.' };
			const r = await saveSetlistRow(db, {
				serviceKey: band.key,
				title: i.title,
				songKey: i.songKey,
				bpm: '',
				chartUrl: '',
				recordingUrl: '',
				by,
				now: opts.now
			});
			if (r.ok) return { ok: true, message: "On the band's setlist.", setlistId: r.id };
			return {
				ok: false,
				status: 400,
				message:
					r.field === 'key' ? 'A key looks like G, Bb, F#m or C.' : 'Give the song a name first.'
			};
		}
	}
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

function inputOf(kind: OrderActionInput['kind'], f: FormData): OrderActionInput {
	const base = {
		date: text(f, 'date'),
		serviceId: text(f, 'serviceId'),
		service: text(f, 'service')
	};
	const version = Number(text(f, 'version')) || 0;
	if (kind === 'start') return { kind, ...base, source: text(f, 'source') as StartSource };
	if (kind === 'save') {
		let items: unknown = null;
		try {
			items = JSON.parse(text(f, 'items'));
		} catch {
			items = null;
		}
		return { kind, ...base, items, version };
	}
	if (kind === 'history') return { kind, ...base };
	if (kind === 'line')
		return { kind, ...base, lineId: text(f, 'lineId'), out: text(f, 'out') === 'yes' };
	if (kind === 'doc')
		return {
			kind,
			...base,
			version,
			docId: text(f, 'docId'),
			keys: text(f, 'keys').split(',').filter(Boolean),
			use: text(f, 'use') === 'yes'
		};
	if (kind === 'restore')
		return { kind, ...base, version, historyId: Number(text(f, 'historyId')) || 0 };
	if (kind === 'twin')
		return {
			kind,
			...base,
			version,
			itemId: text(f, 'itemId'),
			other: text(f, 'other'),
			on: text(f, 'on') === 'yes'
		};
	if (kind === 'setlist')
		return { kind, ...base, title: text(f, 'title'), songKey: text(f, 'songKey') };
	return { kind, ...base, version };
}

function action(kind: OrderActionInput['kind']): Actions[string] {
	return async ({ request, locals, url }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const by = w.rota || w.user.name || 'Leader';
		const out = await applyOrderAction(
			env.DB,
			locals.roles,
			by,
			inputOf(kind, await request.formData()),
			{ person: personKey(locals) }
		);
		if (out.ok) {
			const { ok: _ok, ...rest } = out;
			return rest;
		}
		if (out.status === 404) error(404, 'Not found');
		const { ok: _ok, status, ...rest } = out;
		return fail(status, rest);
	};
}

/**
 * "Seen it" on a late change: for anyone on the service, about themselves only (the person is never
 * a field). A guardian looking at a child's hub answers nothing for them.
 */
const seen: Actions[string] = async ({ request, locals, url }) => {
	if (locals.roles.includes(ACTING_ROLE)) return fail(403, { message: actingRefusal(locals.rota) });
	requireCan(locals, 'service.read', url);
	const form = await request.formData();
	const [id, change] = [Number(text(form, 'alert')), Number(text(form, 'change'))];
	return (await markSeen(env.DB, personKey(locals), id, change, todayIso()))
		? { message: 'Thanks. The leaders can see you have read it.' }
		: fail(409, { message: 'The order has changed again. Read it, then press Seen it.' });
};

function sendAction(kind: SendInput['kind']): Actions[string] {
	return async ({ request, locals, url }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const by = w.rota || w.user.name || 'Leader';
		const out = await applySendAction(
			env.DB,
			env as unknown as SendEnv,
			locals.roles,
			by,
			sendInputOf(kind, await request.formData())
		);
		if (out.ok) {
			const { ok: _ok, ...rest } = out;
			return rest;
		}
		if (out.status === 404) error(404, 'Not found');
		const { ok: _ok, status, ...rest } = out;
		return fail(status, rest);
	};
}

export const orderActions: Actions = {
	orderReview: sendAction('review'),
	orderSend: sendAction('send'),
	orderSendCancel: sendAction('cancel'),
	orderPerson: sendAction('person'),
	orderStart: action('start'),
	orderSave: action('save'),
	orderShare: action('share'),
	orderUnshare: action('unshare'),
	orderRestart: action('restart'),
	orderTwin: action('twin'),
	orderHistory: action('history'),
	orderRestore: action('restore'),
	orderSetlist: action('setlist'),
	orderDoc: action('doc'),
	orderLine: action('line'),
	orderSeen: seen
};
