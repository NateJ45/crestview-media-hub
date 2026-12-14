// Planning Center Services plans as the hub's worship order (docs/REFERENCE.md "Planning Center"). Pure:
// the shapes we keep, the readers for the JSON:API answers, and the map from a plan's items to
// the ParsedOrder the order page and a live run's Start already use (#lib/worship.ts).
//
// Kept: plan and item titles, lengths and order. Never the people on a plan, notes,
// descriptions, details, keys, lyrics or attachments: the readers below copy named fields only.
// Never invent an item: every line comes from a plan item, and headers only name the songs
// under them.
import { serviceNamed } from './catalog.js';
import type { ServiceName } from '#lib/team.js';
import { kindOf, type OrderLine, type ParsedOrder } from '#lib/worship.js';

export type PcoItemType = 'song' | 'header' | 'media' | 'item';
export type PcoPosition = 'pre' | 'during' | 'post';

export interface PcoItem {
	title: string;
	type: PcoItemType;
	/** Seconds, as the plan says; null when it gives none. */
	length: number | null;
	position: PcoPosition;
}

export interface PcoServiceType {
	id: string;
	name: string;
}

/** One plan as the hub stores it (pco_plans). */
export interface PcoPlan {
	planId: string;
	serviceTypeId: string;
	service: ServiceName;
	/** The plan's day in the church's time zone. */
	sunday: string;
	sortDate: string;
	title: string;
	series: string;
	items: PcoItem[];
	planUpdatedAt: string;
}

/** The plan fields read from a Plans answer, before its items are fetched. */
export interface PcoPlanHead {
	id: string;
	title: string;
	series: string;
	sortDate: string;
	updatedAt: string;
}

const MAX_TITLE = 200;
const MAX_ITEMS = 120;
const ID = /^\d{1,20}$/;

const str = (v: unknown, max = MAX_TITLE) =>
	typeof v === 'string'
		? v
				.replace(/[\u0000-\u001f\u007f]+/g, ' ')
				.trim()
				.slice(0, max)
		: '';

function rows(body: unknown): { id: string; attributes: Record<string, unknown> }[] {
	const data = (body as { data?: unknown } | null)?.data;
	if (!Array.isArray(data)) return [];
	return data.flatMap((d) => {
		const r = d as { id?: unknown; attributes?: unknown };
		if (typeof r?.id !== 'string' || !ID.test(r.id)) return [];
		if (!r.attributes || typeof r.attributes !== 'object') return [];
		return [{ id: r.id, attributes: r.attributes as Record<string, unknown> }];
	});
}

/** Service types from GET /service_types: id and name only. */
export function readServiceTypes(body: unknown): PcoServiceType[] {
	return rows(body)
		.map((r) => ({ id: r.id, name: str(r.attributes.name, 80) }))
		.filter((t) => t.name);
}

const iso = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : '');

/** Plans from GET /service_types/<id>/plans: no plan without a date. */
export function readPlans(body: unknown): PcoPlanHead[] {
	return rows(body).flatMap((r) => {
		const sortDate = iso(r.attributes.sort_date);
		if (!sortDate) return [];
		return [
			{
				id: r.id,
				title: str(r.attributes.title),
				series: str(r.attributes.series_title),
				sortDate,
				updatedAt: iso(r.attributes.updated_at) || sortDate
			}
		];
	});
}

const TYPES: PcoItemType[] = ['song', 'header', 'media', 'item'];
const POSITIONS: PcoPosition[] = ['pre', 'during', 'post'];

/** Items from GET /plans/<id>/items, in plan order (by sequence). Titles, types and lengths only. */
export function readItems(body: unknown): PcoItem[] {
	return rows(body)
		.map((r) => {
			const a = r.attributes;
			const type = TYPES.includes(a.item_type as PcoItemType)
				? (a.item_type as PcoItemType)
				: 'item';
			const position = POSITIONS.includes(a.service_position as PcoPosition)
				? (a.service_position as PcoPosition)
				: 'during';
			const length =
				typeof a.length === 'number' && Number.isFinite(a.length) && a.length > 0
					? Math.min(Math.round(a.length), 6 * 3600)
					: null;
			const seq = typeof a.sequence === 'number' ? a.sequence : Number.MAX_SAFE_INTEGER;
			return { seq, item: { title: str(a.title), type, length, position } };
		})
		.sort((x, y) => x.seq - y.seq)
		.slice(0, MAX_ITEMS)
		.map((x) => x.item);
}

/** Items as stored: the same named fields again, so a stored row can never carry more. */
export function storedItems(raw: unknown): PcoItem[] {
	if (!Array.isArray(raw)) return [];
	return raw.slice(0, MAX_ITEMS).flatMap((i) => {
		const r = i as Partial<PcoItem>;
		if (!r || !TYPES.includes(r.type as PcoItemType)) return [];
		return [
			{
				title: str(r.title),
				type: r.type as PcoItemType,
				length: typeof r.length === 'number' && r.length > 0 ? r.length : null,
				position: POSITIONS.includes(r.position as PcoPosition)
					? (r.position as PcoPosition)
					: 'during'
			}
		];
	});
}

/**
 * Which of our services a service type is: the admin's pick, else worked out from its name
 * ("Traditional 9:30", "Contemporary"). Null for any other type (youth night, a concert).
 */
export function serviceOfType(
	type: PcoServiceType,
	picks: { traditional: string | null; contemporary: string | null }
): ServiceName | null {
	if (picks.traditional === type.id) return 'Traditional';
	if (picks.contemporary === type.id) return 'Contemporary';
	if (picks.traditional || picks.contemporary) {
		// A pick for one service still lets the other be worked out, never the same one twice.
		const guess = guessService(type.name);
		if (guess === 'Traditional' && !picks.traditional) return guess;
		if (guess === 'Contemporary' && !picks.contemporary) return guess;
		return null;
	}
	return guessService(type.name);
}

function guessService(name: string): ServiceName | null {
	if (/tradition/i.test(name)) return 'Traditional';
	if (/contemporary/i.test(name)) return 'Contemporary';
	return serviceNamed(name);
}

/** "4:30" from seconds; "" for none. */
export function lengthLabel(seconds: number | null | undefined): string {
	if (!seconds || seconds <= 0) return '';
	const m = Math.floor(seconds / 60);
	const s = seconds % 60;
	return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * The plan as a run of service. Only items in the service itself (`during`; the countdown before
 * and anything after are left out). A header is not an item: it names the songs under it, so
 * cuesFor can match "Worship" or "Hymn of praise" to the usual order. A song with no header is
 * headed "Song". Null when the plan has no items in the service, so the import is used instead.
 */
export function planToOrder(
	plan: Pick<PcoPlan, 'sunday' | 'title' | 'series' | 'items'>
): ParsedOrder | null {
	let section = '';
	const items: OrderLine[] = [];
	for (const it of plan.items) {
		if (it.position !== 'during') continue;
		if (it.type === 'header') {
			section = it.title;
			continue;
		}
		if (!it.title && it.type !== 'song') continue;
		const notes = it.length ? [lengthLabel(it.length)] : [];
		if (it.type === 'song') {
			const heading = (section || 'Song').toUpperCase();
			items.push({
				heading,
				title: it.title,
				who: '',
				hymn: null,
				notes,
				kind: 'song',
				length: it.length ?? undefined
			});
		} else {
			const heading = it.title.toUpperCase();
			items.push({
				heading,
				title: '',
				who: '',
				hymn: null,
				notes,
				kind: kindOf(heading),
				length: it.length ?? undefined
			});
		}
	}
	if (!items.length) return null;
	return {
		type: 'order',
		header: [plan.sunday, plan.title, plan.series].filter(Boolean),
		items
	};
}

/** Pick one plan per service for a day: the earliest time, then the newest edit. */
export function plansByService(plans: PcoPlan[]): Partial<Record<ServiceName, PcoPlan>> {
	const out: Partial<Record<ServiceName, PcoPlan>> = {};
	const sorted = [...plans].sort(
		(a, b) => a.sortDate.localeCompare(b.sortDate) || b.planUpdatedAt.localeCompare(a.planUpdatedAt)
	);
	for (const p of sorted) if (!out[p.service]) out[p.service] = p;
	return out;
}
