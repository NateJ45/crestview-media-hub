// Who gets the order of service by email (docs/SERVICE-PAGE-PLAN.md section 4 "Who is on the list",
// slice 9). Worked out from what the hub already holds, never typed: nobody is named in code.
//
//   Everyone on that service: AV, Creative and added seats from the rota row; band seats from
//     `listBandServices`, leaving out anyone who said they can't.
//   The pastors: `role_grants` with the role `pastor`, not revoked.
//   Band and AV leaders: `bandLeaders` (worship leads and admins) and Setup's AV leaders.
//   Added: "Always include" rows in `service_order_people`. "Never include" takes anyone out.
//
// People by key (a rota name or guest:<sign-in id>), each once, by key and by address. Who actually
// gets each copy is `recipientsFor` (member-mail.ts, guardian "instead"), the same function the
// delivery uses, so an under 18 whose copy goes to a parent or guardian shows as exactly that. The
// addresses are read here only to know who can be reached and to put one email per address; they
// never leave this file (the review gets names, groups and two yes/nos). Called only from the
// leader's POST actions (order-actions.ts), so making an account ahead of a first sign-in for a
// pastor named by address (`ensureWorshipAccount`, which sends nothing) is allowed here.
import { isBareEmail } from '#lib/contact-link.js';
import { serviceIdOf } from '#lib/catalog.js';
import { NOT_NEEDED, type Person, type Service } from '#lib/rota-types.js';
import { allSlots, parseSlot, isTeamSeat } from '#lib/slots.js';
import { parseCoordinators } from './access.js';
import { bandLeaders } from './band-mail.js';
import { bandOn, bandSeatStates, listBandServices } from './band-rota.js';
import { getMeta, listPeople } from './db.js';
import { fridayRecipient } from './friday-mail.js';
import { recipientsFor } from './member-mail.js';
import { getHubSettings } from './hub-settings.js';
import { orderPeopleRules } from './order-sends.js';
import { ensureWorshipAccount } from './worship-accounts.js';
import { bandFor, type OrderTarget } from './service-page/order-editor.js';

import { RECIPIENT_GROUPS, type RecipientGroup, type ReviewPerson } from '#lib/order-send.js';

export { RECIPIENT_GROUPS, type RecipientGroup, type ReviewPerson };

export interface OrderRecipients {
	/** In group order, each person once. */
	people: ReviewPerson[];
	/** "Never include": left out of every order email. */
	never: { key: string; name: string }[];
	/** People the hub knows who are not on the list, for "Add someone". */
	known: { key: string; name: string }[];
}

const low = (s: string) => s.trim().toLowerCase();

/** "Sam Smith" to "Sam S.", "Sam" stays "Sam". */
export function shortName(full: string): string {
	const parts = full.trim().split(/\s+/).filter(Boolean);
	if (!parts.length) return 'Someone';
	return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

interface Who {
	key: string;
	name: string;
	address: string | null;
}

/** Everyone the hub knows as a person key, with a name and (privately) an address. */
async function directory(db: D1Database, people: readonly Person[]) {
	const roster = new Map<string, Who>();
	const byAddress = new Map<string, string>();
	for (const p of people) {
		const to = fridayRecipient(p, people)?.to ?? null;
		roster.set(low(p.rota), { key: p.rota, name: shortName(p.full || p.rota), address: to });
		const own = low(p.email);
		if (own && !byAddress.has(own)) byAddress.set(own, p.rota);
	}
	const guests = new Map<string, Who>();
	const guestByAddress = new Map<string, string>();
	const { results } = await db
		.prepare(`SELECT id, name, email FROM "user"`)
		.all<{ id: string; name: string | null; email: string }>();
	for (const u of results ?? []) {
		const address = low(u.email ?? '');
		const key = `guest:${u.id}`;
		guests.set(low(key), {
			key,
			name: shortName(u.name || 'Worship team'),
			address: isBareEmail(address) ? address : null
		});
		if (address) guestByAddress.set(address, key);
	}
	const find = (key: string): Who | null => roster.get(low(key)) ?? guests.get(low(key)) ?? null;
	/** A key for an address: the Roster person first, else their sign-in. */
	const keyForAddress = (address: string): string | null =>
		byAddress.get(low(address)) ?? guestByAddress.get(low(address)) ?? null;
	return { roster, guests, find, keyForAddress };
}

/** The rota names on AV and Creative seats of this order: the service's own and the whole day's. */
export function seatPeople(row: Service, t: OrderTarget): string[] {
	const slots = row.slots as Record<string, string | undefined>;
	const out: string[] = [];
	for (const k of allSlots(row.slots)) {
		const v = (slots[k] ?? '').trim();
		if (!v || v === NOT_NEEDED || isTeamSeat(k)) continue;
		const seat = parseSlot(k);
		if (!seat) continue;
		const mine = t.special || seat.part === 'day' || serviceIdOf(seat.part) === t.service;
		if (mine) out.push(v);
	}
	return out;
}

/**
 * The list for one order. `rows` are the date's rota rows. Never throws on a missing part: a part
 * that cannot be read gives nobody, so the list can only be shorter, never wider.
 */
export async function orderRecipients(
	db: D1Database,
	t: OrderTarget,
	rows: readonly Service[],
	opts: { adminEmails?: string; makeAccounts?: boolean } = {}
): Promise<OrderRecipients> {
	const [people, meta, settings, rules, pastors] = await Promise.all([
		listPeople(db),
		getMeta(db),
		getHubSettings(db),
		orderPeopleRules(db),
		db
			.prepare(
				`SELECT subject, kind, name FROM role_grants WHERE role = 'pastor' AND revoked_at IS NULL`
			)
			.all<{ subject: string; kind: 'rota' | 'email'; name: string | null }>()
			.then((r) => r.results ?? [])
			.catch(() => [])
	]);

	// A pastor named by address who has never signed in gets an account first (sends nothing).
	if (opts.makeAccounts) {
		const onRoster = new Set(people.map((p) => low(p.email)).filter(Boolean));
		for (const g of pastors)
			if (g.kind === 'email' && !onRoster.has(low(g.subject)))
				await ensureWorshipAccount(db, g.subject, g.name);
	}
	const dir = await directory(db, people);

	const candidates: { key: string; group: RecipientGroup }[] = [];
	const add = (key: string | null | undefined, group: RecipientGroup) => {
		if (key && key.trim()) candidates.push({ key: key.trim(), group });
	};

	// Everyone on that service.
	const row = rows.find((r) => r.id === t.serviceId);
	if (row) for (const p of seatPeople(row, t)) add(p, 'service');
	if (bandOn(settings)) {
		const bands = await listBandServices(db, t.date, t.date).catch(() => []);
		const band = bandFor(t, bands);
		if (band) {
			const states = await bandSeatStates(db, [band]).catch(() => ({}) as Record<string, string>);
			for (const s of band.seats) {
				if (!s.person) continue;
				if (states[`${band.key}|${s.positionId}|${s.seat}`] === 'cant') continue;
				add(s.person, 'service');
			}
		}
	}

	// The pastors.
	for (const g of pastors)
		add(g.kind === 'rota' ? g.subject : dir.keyForAddress(g.subject), 'pastors');

	// Band and AV leaders.
	const leaders = await bandLeaders({ db, people }, { ADMIN_EMAILS: opts.adminEmails }).catch(
		() => []
	);
	for (const l of leaders) add(l.rota, 'leaders');
	for (const rota of parseCoordinators(meta?.setup?.coordinators)) add(rota, 'leaders');

	// Always included.
	for (const r of rules) if (r.mode === 'always') add(r.person, 'added');

	const never = new Set(rules.filter((r) => r.mode === 'never').map((r) => low(r.person)));
	const seenKey = new Set<string>();
	const unique: { who: Who; group: RecipientGroup }[] = [];
	for (const c of candidates) {
		const who = dir.find(c.key);
		// Someone the hub does not know (a stale seat, a removed account) cannot be emailed.
		if (!who) continue;
		const k = low(who.key);
		if (seenKey.has(k) || never.has(k)) continue;
		seenKey.add(k);
		unique.push({ who, group: c.group });
	}
	// Who really gets each copy, by the delivery's own function (one read set, side by side).
	const readers = await Promise.all(
		unique.map((u) => recipientsFor({ db, people }, u.who.key, 'instead').catch(() => []))
	);
	const seenAddress = new Set<string>();
	const list: ReviewPerson[] = [];
	unique.forEach(({ who, group }, i) => {
		const to = readers[i];
		// Each person once by their own address: one email per address. A guardian's copy for a
		// child is that child's own (two brothers may share a parent), so it is not folded.
		const own = to.find((r) => !r.child)?.to;
		if (own) {
			if (seenAddress.has(own)) return;
			seenAddress.add(own);
		}
		list.push({
			key: who.key,
			name: who.name,
			group,
			reachable: to.length > 0,
			guardian: to.length > 0 && to.every((r) => !!r.child)
		});
	});
	list.sort((a, b) => RECIPIENT_GROUPS.indexOf(a.group) - RECIPIENT_GROUPS.indexOf(b.group) || 0);

	const neverList = rules
		.filter((r) => r.mode === 'never')
		.map((r) => dir.find(r.person))
		.filter((w): w is Who => !!w)
		.map((w) => ({ key: w.key, name: w.name }));

	// "Add someone": people the hub already knows (Roster, and signed-in people on a team or with a
	// grant), with an address, not on the list and not left out.
	const teamGuests = await db
		.prepare(
			`SELECT lower(trim(subject)) AS email FROM team_members WHERE kind = 'email' AND revoked_at IS NULL
			 UNION SELECT lower(trim(subject)) FROM role_grants WHERE kind = 'email' AND revoked_at IS NULL`
		)
		.all<{ email: string }>()
		.then((r) => r.results ?? [])
		.catch(() => []);
	const knownKeys = new Set<string>();
	const known: { key: string; name: string }[] = [];
	const offer = (w: Who | null) => {
		if (!w || !w.address) return;
		const k = low(w.key);
		if (seenKey.has(k) || never.has(k) || knownKeys.has(k)) return;
		knownKeys.add(k);
		known.push({ key: w.key, name: w.name });
	};
	for (const p of people) if (low(p.status) === 'on rota') offer(dir.find(p.rota));
	for (const g of teamGuests) {
		const key = dir.keyForAddress(g.email);
		if (key) offer(dir.find(key));
	}
	known.sort((a, b) => a.name.localeCompare(b.name));

	return { people: list, never: neverList, known };
}
