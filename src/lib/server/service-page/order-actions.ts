// The order editor's actions (docs/SERVICE-PAGE-PLAN.md section 4, slice 8): start an order, save
// the working copy, show it on the page or take it off, start again, and put a song on the band's
// setlist. Every one asks `worship.manage` on the server; the setlist also asks `band.manage`.
// Each write goes through the one writer (`service-orders.ts`, guarded by `version`) or, for the
// setlist, `saveSetlistRow`. The send (slice 9) is `order-send-actions.ts`: a press of Send only
// stores a row for the pull, behind a review that shows who will get it.
//
// The logic is `applyOrderAction` (pure of the request, so the specs call it directly); the route
// spreads `orderActions` beside the other parts' actions.
import { error, fail } from '@sveltejs/kit';
import type { Actions } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can, type AnyRole } from '#lib/capabilities.js';
import { staleWords, type ServiceItem } from '#lib/service-order.js';
import type { StartSource } from '#lib/service-order-edit.js';
import { requireCan } from '../guards.js';
import { bandOn, listBandServices } from '../band-rota.js';
import { saveSetlistRow } from '../band-setlist.js';
import { servicesInRange, todayIso } from '../db.js';
import { getHubSettings } from '../hub-settings.js';
import {
	archiveServiceOrder,
	saveServiceOrder,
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

/** The order the form names, if it is on that date, the date is today or later, and it exists. */
async function targetFor(
	db: D1Database,
	i: { date: string; serviceId: string; service: string },
	today: string
): Promise<OrderTarget | null> {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date) || i.date < today) return null;
	const rows = await servicesInRange(db, i.date, i.date);
	return (
		targetsOf(rows).find((t) => t.serviceId === i.serviceId && t.service === i.service) ?? null
	);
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
	opts: { today?: string; now?: Date } = {}
): Promise<OrderActionOutcome> {
	if (!can(roles as AnyRole[], 'worship.manage')) return NOT_FOUND;
	const today = opts.today ?? todayIso();
	const t = await targetFor(db, i, today);
	if (!t) return NOT_FOUND;
	const ids = { serviceId: t.serviceId, service: t.service, by };
	switch (i.kind) {
		case 'start': {
			const options = await startOptions(db, t, await dateSources(db, t.date));
			const pick = options.find((o) => o.source === i.source);
			if (!pick)
				return { ok: false, status: 400, message: 'That is not there to start from any more.' };
			const r = await startServiceOrder(
				db,
				{ ...ids, items: pick.items, source: pick.stored, sourceRef: pick.ref },
				opts.now
			);
			return outcome(r, 'Started.', opts.now);
		}
		case 'save':
			return outcome(
				await saveServiceOrder(
					db,
					{ ...ids, items: i.items, expectedVersion: i.version },
					opts.now
				),
				'Saved.',
				opts.now
			);
		case 'share':
			return outcome(
				await shareServiceOrder(db, { ...ids, expectedVersion: i.version }, opts.now),
				'It is on the page now.',
				opts.now
			);
		case 'unshare':
			return outcome(
				await unshareServiceOrder(db, { ...ids, expectedVersion: i.version }, opts.now),
				'Taken off the page. Everyone sees the file or the usual order again.',
				opts.now
			);
		case 'restart':
			return outcome(
				await archiveServiceOrder(db, { ...ids, expectedVersion: i.version }, opts.now),
				'Put away. Choose where to start again.',
				opts.now
			);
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
			inputOf(kind, await request.formData())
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
	orderSetlist: action('setlist')
};
