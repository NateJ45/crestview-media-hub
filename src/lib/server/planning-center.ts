// Planning Center Services plans into the worship order (docs/REFERENCE.md "Planning Center",
// docs/SWITCH.md). Dark until switched on: nothing runs unless the Worker secrets PCO_APP_ID and
// PCO_SECRET are both set AND an admin has switched it on (/admin/worship, worship.planning).
//
// - Fetches only from the 5-minute pull (`refreshPlanningCenter`, at most every 10 minutes) and
//   after a verified webhook, never on a page request. It never throws.
// - Keeps only plan and item titles, lengths and order (#lib/planning-center.ts readers). Never
//   the people on a plan, notes or team schedules: the Sheet stays master for the AV rota.
// - The order page and a live run's Start read `pcoPlansFor`: a plan wins over the planner's
//   Word or PDF import for the same Sunday and service; the import stays the fallback.
import type { ServiceName } from '#lib/team.js';
import {
	plansByService,
	readItems,
	readPlans,
	readServiceTypes,
	serviceOfType,
	storedItems,
	type PcoPlan,
	type PcoServiceType
} from '#lib/planning-center.js';
import { nyDay } from '#lib/worship.js';
import { addDays, audit, todayIso } from './db.js';
import { bodyText } from './read-capped.js';

export const PCO_API = 'https://api.planningcenteronline.com/services/v2';

export const PCO_LIMITS = {
	/** The pull fetches at most this often. */
	everyMs: 10 * 60 * 1000,
	/** A webhook may fetch again sooner, but not more than this often. */
	webhookEveryMs: 60 * 1000,
	/** Upcoming plans read per service type. */
	plansPerType: 6,
	/** A single answer larger than this is refused unread. */
	answerBytes: 1_000_000,
	/** A webhook body larger than this is refused before its signature is checked. */
	webhookBytes: 64 * 1024,
	timeoutMs: 10_000
} as const;

export interface PcoEnv {
	PCO_APP_ID?: string;
	PCO_SECRET?: string;
	PCO_WEBHOOK_SECRET?: string;
}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

const hasToken = (env: PcoEnv) => !!(env.PCO_APP_ID && env.PCO_SECRET);

// ---------------------------------------------------------------------------------------------
// The switch and its screen

type SettingsRow = {
	mode: string;
	traditional_type: string | null;
	contemporary_type: string | null;
	types: string;
	updated_at: string;
	updated_by: string;
	pulled_at: string | null;
	ok_at: string | null;
	problem: string | null;
};

export interface PcoState {
	/** An admin has switched it on. */
	wanted: boolean;
	/** The token (both Worker secrets) is there. */
	ready: boolean;
	/** The webhook secret is there, so plan changes arrive at once. */
	webhook: boolean;
	on: boolean;
	types: PcoServiceType[];
	/** The admin's picks; null = worked out from the name. */
	traditional: string | null;
	contemporary: string | null;
	/** What each fetched type is used for, after the picks and the names. */
	uses: Record<string, ServiceName | null>;
	okAt: string | null;
	problem: string | null;
	updatedBy: string | null;
	/** Upcoming plans stored, per service. */
	upcoming: Record<ServiceName, number>;
}

function typesOf(raw: string | null | undefined): PcoServiceType[] {
	try {
		const v = JSON.parse(raw ?? '[]') as unknown;
		return Array.isArray(v)
			? v.flatMap((t) =>
					typeof t?.id === 'string' && typeof t?.name === 'string'
						? [{ id: t.id, name: t.name }]
						: []
				)
			: [];
	} catch {
		return [];
	}
}

const readSettings = (db: D1Database) =>
	db.prepare(`SELECT * FROM pco_settings WHERE id = 1`).first<SettingsRow>();

export async function pcoState(db: D1Database, env: PcoEnv, now = new Date()): Promise<PcoState> {
	const [s, counts] = await Promise.all([
		readSettings(db),
		db
			.prepare(`SELECT service, COUNT(*) AS n FROM pco_plans WHERE sunday >= ? GROUP BY service`)
			.bind(todayIso(now))
			.all<{ service: ServiceName; n: number }>()
	]);
	const types = typesOf(s?.types);
	const picks = {
		traditional: s?.traditional_type ?? null,
		contemporary: s?.contemporary_type ?? null
	};
	const upcoming: Record<ServiceName, number> = { Traditional: 0, Contemporary: 0 };
	for (const r of counts.results) if (r.service in upcoming) upcoming[r.service] = r.n;
	const wanted = s?.mode === 'on';
	return {
		wanted,
		ready: hasToken(env),
		webhook: !!env.PCO_WEBHOOK_SECRET,
		on: wanted && hasToken(env),
		types,
		...picks,
		uses: Object.fromEntries(types.map((t) => [t.id, serviceOfType(t, picks)])),
		okAt: s?.ok_at ?? null,
		problem: s?.problem ?? null,
		updatedBy: s?.updated_by ?? null,
		upcoming
	};
}

async function ensureRow(db: D1Database, by: string, now: Date) {
	await db
		.prepare(
			`INSERT INTO pco_settings (id, mode, updated_at, updated_by) VALUES (1, 'off', ?1, ?2)
			 ON CONFLICT (id) DO NOTHING`
		)
		.bind(now.toISOString(), by)
		.run();
}

export async function setPcoOn(
	db: D1Database,
	on: boolean,
	by: string,
	now = new Date()
): Promise<void> {
	await ensureRow(db, by, now);
	// Switching on clears the claim, so the next pull fetches at once.
	await db
		.prepare(
			`UPDATE pco_settings SET mode = ?1, updated_at = ?2, updated_by = ?3,
			   pulled_at = CASE WHEN ?1 = 'on' THEN NULL ELSE pulled_at END WHERE id = 1`
		)
		.bind(on ? 'on' : 'off', now.toISOString(), by)
		.run();
	await audit(db, by, 'planning-center', { on });
}

/** Which service type is which service; '' or null = work it out from the name. */
export async function setPcoTypes(
	db: D1Database,
	picks: { traditional: string | null; contemporary: string | null },
	by: string,
	now = new Date()
): Promise<'ok' | 'same' | 'unknown'> {
	const s = await readSettings(db);
	const known = new Set(typesOf(s?.types).map((t) => t.id));
	const t = picks.traditional || null;
	const c = picks.contemporary || null;
	if ((t && !known.has(t)) || (c && !known.has(c))) return 'unknown';
	if (t && t === c) return 'same';
	await ensureRow(db, by, now);
	await db
		.prepare(
			`UPDATE pco_settings SET traditional_type = ?1, contemporary_type = ?2, updated_at = ?3,
			   updated_by = ?4, pulled_at = NULL WHERE id = 1`
		)
		.bind(t, c, now.toISOString(), by)
		.run();
	await audit(db, by, 'planning-center-types', { traditional: t, contemporary: c });
	return 'ok';
}

// ---------------------------------------------------------------------------------------------
// Fetching (the pull and the webhook only)

class PcoProblem extends Error {}

async function getJson(fetcher: Fetcher, env: PcoEnv, path: string): Promise<unknown> {
	const auth = btoa(`${env.PCO_APP_ID}:${env.PCO_SECRET}`);
	let res: Response;
	try {
		res = await fetcher(`${PCO_API}${path}`, {
			headers: { authorization: `Basic ${auth}`, accept: 'application/json' },
			signal: AbortSignal.timeout(PCO_LIMITS.timeoutMs)
		});
	} catch {
		throw new PcoProblem('Planning Center did not answer.');
	}
	if (res.status === 401 || res.status === 403)
		throw new PcoProblem('Planning Center refused the token. Check PCO_APP_ID and PCO_SECRET.');
	if (res.status === 429) throw new PcoProblem('Planning Center asked us to slow down.');
	if (!res.ok) throw new PcoProblem(`Planning Center answered ${res.status}.`);
	const text = await res.text();
	if (text.length > PCO_LIMITS.answerBytes) throw new PcoProblem('Planning Center sent too much.');
	try {
		return JSON.parse(text);
	} catch {
		throw new PcoProblem('Planning Center sent something unreadable.');
	}
}

export type RefreshResult =
	'no-token' | 'off' | 'too-soon' | { ok: true; plans: number } | { ok: false; problem: string };

/**
 * Fetch the service types and the upcoming plans for our two services, with their items, and
 * mirror them into pco_plans (an upcoming plan gone from Planning Center goes here too; past
 * plans stay). Never throws. `webhook` lets a verified plan change fetch sooner than the pull.
 */
export async function refreshPlanningCenter(
	db: D1Database,
	env: PcoEnv,
	opts: { now?: Date; fetcher?: Fetcher; webhook?: boolean } = {}
): Promise<RefreshResult> {
	try {
		if (!hasToken(env)) return 'no-token';
		const now = opts.now ?? new Date();
		const s = await readSettings(db);
		if (s?.mode !== 'on') return 'off';
		const gap = opts.webhook ? PCO_LIMITS.webhookEveryMs : PCO_LIMITS.everyMs;
		const before = new Date(now.getTime() - gap).toISOString();
		// The claim: one guarded write, so two pulls (or a pull and a webhook) never both fetch.
		const claim = await db
			.prepare(
				`UPDATE pco_settings SET pulled_at = ?1
				 WHERE id = 1 AND mode = 'on' AND (pulled_at IS NULL OR pulled_at <= ?2)`
			)
			.bind(now.toISOString(), before)
			.run();
		if (!claim.meta.changes) return 'too-soon';
		const fetcher: Fetcher = opts.fetcher ?? ((u, i) => fetch(u, i));
		try {
			const plans = await fetchPlans(db, env, fetcher, s, now);
			await db
				.prepare(`UPDATE pco_settings SET ok_at = ?1, problem = NULL WHERE id = 1`)
				.bind(now.toISOString())
				.run();
			return { ok: true, plans };
		} catch (e) {
			const problem =
				e instanceof PcoProblem ? e.message : 'Something went wrong reading Planning Center.';
			await db.prepare(`UPDATE pco_settings SET problem = ?1 WHERE id = 1`).bind(problem).run();
			return { ok: false, problem };
		}
	} catch {
		return { ok: false, problem: 'Something went wrong reading Planning Center.' };
	}
}

async function fetchPlans(
	db: D1Database,
	env: PcoEnv,
	fetcher: Fetcher,
	s: SettingsRow,
	now: Date
): Promise<number> {
	const types = readServiceTypes(await getJson(fetcher, env, '/service_types?per_page=100'));
	await db
		.prepare(`UPDATE pco_settings SET types = ?1 WHERE id = 1`)
		.bind(JSON.stringify(types))
		.run();
	const picks = { traditional: s.traditional_type, contemporary: s.contemporary_type };
	const ours = types.flatMap((t) => {
		const service = serviceOfType(t, picks);
		return service ? [{ type: t, service }] : [];
	});
	const today = todayIso(now);
	const after = addDays(today, -1);
	const fetched = await Promise.all(
		ours.map(async ({ type, service }) => {
			const heads = readPlans(
				await getJson(
					fetcher,
					env,
					`/service_types/${type.id}/plans?filter=after&after=${after}&order=sort_date&per_page=${PCO_LIMITS.plansPerType}`
				)
			).slice(0, PCO_LIMITS.plansPerType);
			const plans = await Promise.all(
				heads.map(async (h): Promise<PcoPlan> => {
					const items = readItems(
						await getJson(
							fetcher,
							env,
							`/service_types/${type.id}/plans/${h.id}/items?per_page=100`
						)
					);
					return {
						planId: h.id,
						serviceTypeId: type.id,
						service,
						sunday: nyDay(h.sortDate),
						sortDate: h.sortDate,
						title: h.title,
						series: h.series,
						items,
						planUpdatedAt: h.updatedAt
					};
				})
			);
			return { type, plans };
		})
	);
	const at = now.toISOString();
	const writes: D1PreparedStatement[] = [];
	// Types no longer ours: their upcoming plans go (a pick moved, or the type was renamed).
	const ourIds = ours.map((o) => o.type.id);
	writes.push(
		db
			.prepare(
				`DELETE FROM pco_plans WHERE sunday >= ?1 AND service_type_id NOT IN (SELECT value FROM json_each(?2))`
			)
			.bind(today, JSON.stringify(ourIds))
	);
	let count = 0;
	for (const { type, plans } of fetched) {
		writes.push(
			db
				.prepare(
					`DELETE FROM pco_plans WHERE service_type_id = ?1 AND sunday >= ?2
					 AND plan_id NOT IN (SELECT value FROM json_each(?3))`
				)
				.bind(type.id, today, JSON.stringify(plans.map((p) => p.planId)))
		);
		for (const p of plans) {
			count++;
			writes.push(
				db
					.prepare(
						`INSERT INTO pco_plans (plan_id, service_type_id, service, sunday, sort_date, title, series,
						   items, plan_updated_at, fetched_at)
						 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
						 ON CONFLICT (plan_id) DO UPDATE SET service_type_id = ?2, service = ?3, sunday = ?4,
						   sort_date = ?5, title = ?6, series = ?7, items = ?8, plan_updated_at = ?9, fetched_at = ?10`
					)
					.bind(
						p.planId,
						p.serviceTypeId,
						p.service,
						p.sunday,
						p.sortDate,
						p.title,
						p.series,
						JSON.stringify(p.items),
						p.planUpdatedAt,
						at
					)
			);
		}
	}
	await db.batch(writes);
	return count;
}

// ---------------------------------------------------------------------------------------------
// The webhook (POST /api/pco)

function hexBytes(hex: string): Uint8Array<ArrayBuffer> | null {
	if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
	const out = new Uint8Array(new ArrayBuffer(32));
	for (let i = 0; i < 32; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	return out;
}

/**
 * Planning Center signs each delivery: X-PCO-Webhooks-Authenticity is the hex HMAC-SHA256 of
 * the raw body with the subscription's authenticity secret. Checked in constant time.
 */
export async function webhookSigned(
	secret: string,
	body: string,
	header: string | null
): Promise<boolean> {
	const sig = hexBytes((header ?? '').trim());
	if (!sig || !secret) return false;
	const key = await crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['verify']
	);
	return crypto.subtle.verify('HMAC', key, sig, new TextEncoder().encode(body));
}

/** Does a verified delivery name a plan change (a plan, or an item on one)? */
export function isPlanEvent(body: string): boolean {
	try {
		const data = (JSON.parse(body) as { data?: unknown }).data;
		const list = Array.isArray(data) ? data : [data];
		return list.some((d) => {
			const name = (d as { attributes?: { name?: unknown } })?.attributes?.name;
			return typeof name === 'string' && /^services\.v2\.events\.plan\b/.test(name);
		});
	} catch {
		return false;
	}
}

/**
 * The webhook route's work. 404 while the webhook secret is unset; 401 for a bad signature;
 * nothing is read from or written to D1 before the signature checks out. A verified plan change
 * fetches again in the background (`later`, waitUntil), within the webhook limit.
 */
export async function handlePcoWebhook(
	db: D1Database,
	env: PcoEnv,
	request: Request,
	later: (p: Promise<unknown>) => void,
	fetcher?: Fetcher
): Promise<Response> {
	const secret = env.PCO_WEBHOOK_SECRET;
	if (!secret) return new Response('Not found', { status: 404 });
	const body = await bodyText(request, PCO_LIMITS.webhookBytes);
	if (body === null) return new Response('Too large', { status: 413 });
	if (!(await webhookSigned(secret, body, request.headers.get('x-pco-webhooks-authenticity'))))
		return new Response('Unauthorized', { status: 401 });
	if (isPlanEvent(body)) later(refreshPlanningCenter(db, env, { webhook: true, fetcher }));
	return new Response('ok');
}

// ---------------------------------------------------------------------------------------------
// Reading (the order page and a live run's Start)

type PlanRow = {
	plan_id: string;
	service_type_id: string;
	service: ServiceName;
	sunday: string;
	sort_date: string;
	title: string;
	series: string;
	items: string;
	plan_updated_at: string;
};

function planOf(r: PlanRow): PcoPlan {
	let items: unknown = [];
	try {
		items = JSON.parse(r.items);
	} catch {
		items = [];
	}
	return {
		planId: r.plan_id,
		serviceTypeId: r.service_type_id,
		service: r.service,
		sunday: r.sunday,
		sortDate: r.sort_date,
		title: r.title,
		series: r.series,
		items: storedItems(items),
		planUpdatedAt: r.plan_updated_at
	};
}

/**
 * The Planning Center plan per service for a day, only while the switch is on. Never throws or
 * writes: any problem reads as no plan, so the import is used.
 */
export async function pcoPlansFor(
	db: D1Database,
	sunday: string
): Promise<Partial<Record<ServiceName, PcoPlan>>> {
	try {
		const { results } = await db
			.prepare(
				`SELECT p.* FROM pco_plans p JOIN pco_settings s ON s.id = 1 AND s.mode = 'on'
				 WHERE p.sunday = ?`
			)
			.bind(sunday)
			.all<PlanRow>();
		return plansByService(results.map(planOf));
	} catch {
		return {};
	}
}

/** The same for every day in a span, by day: one read however many days (Many weeks). */
export async function pcoPlansBetween(
	db: D1Database,
	from: string,
	to: string
): Promise<Map<string, Partial<Record<ServiceName, PcoPlan>>>> {
	try {
		const { results } = await db
			.prepare(
				`SELECT p.* FROM pco_plans p JOIN pco_settings s ON s.id = 1 AND s.mode = 'on'
				 WHERE p.sunday >= ? AND p.sunday <= ?`
			)
			.bind(from, to)
			.all<PlanRow>();
		const days = Map.groupBy(results.map(planOf), (p) => p.sunday);
		return new Map([...days].map(([day, plans]) => [day, plansByService(plans)]));
	} catch {
		return new Map();
	}
}
