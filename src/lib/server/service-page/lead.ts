// What a leader sees added to the page (slice 6, docs/SERVICE-PAGE-PLAN.md section 5): who could
// take each place, the team menu's facts, and the suggestions. Streamed, so the page never waits
// for it. Returns null for anyone who leads no team here, on a past date, and for a guardian
// looking at a child's hub, so none of it is in anyone else's data. Full rota names appear only
// here, only for a leader of that team. Every write is another function: this part reads.
import { jobName } from '#lib/catalog.js';
import {
	factsFor,
	slotWarnings as bandWarnings,
	type FactPerson,
	type SkillLevel
} from '#lib/band.js';
import { draftPlan } from '#lib/rota-draft.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { creativeTeam, onRotaFor, slotTeam as teamOfSlot } from '#lib/rota-teams.js';
import {
	NOT_NEEDED,
	isCreativeSlot,
	type Person,
	type Service,
	type Training
} from '#lib/rota-types.js';
import {
	SLOT_TRAINING,
	isAway,
	isBusy,
	mayCover,
	monthDaysOf,
	monthKey,
	monthMax,
	overMonthly
} from '#lib/slot-warnings.js';
import {
	ROOM_OF,
	lastWords,
	leadTeams,
	rankCandidates,
	sharePicks,
	type LeadCandidate,
	type LeadCard,
	type LeadOther,
	type LeadPart,
	type LeadSeat
} from '#lib/service-lead.js';
import type { SlotKey } from '#lib/rota-types.js';
import type { PageTeam } from '#lib/service-page.js';
import { allSlots } from '#lib/slots.js';
import { can } from '#lib/capabilities.js';
import { draftBand } from '#lib/band-draft.js';
import { fillCandidates, serviceFit, type Candidate } from '../admin-fill.js';
import { coverHistory } from '../admin-data.js';
import { liveAway } from '../away-store.js';
import {
	bandOn,
	listBandPeople,
	listBandServices,
	memberMax,
	rosterMaxes,
	type BandServiceView
} from '../band-rota.js';
import { creativeRoleRows } from '../creative-team.js';
import { listPeople, listTraining, servicesInRange } from '../db.js';
import { getHubSettings } from '../hub-settings.js';
import { draftInput } from '../rota-draft.js';
import { requestsFor } from '../requests.js';
import { sundayStepCounts } from '../requests.js';
import { progressFor } from '../training-paths.js';
import { clockWords, nudgedToday, unansweredFor, type Unanswered } from '../service-nudges.js';
import { teamLeadSeats } from '../team-seats.js';
import type { ServiceDay, ServiceViewer } from './context.js';

const LEVEL_RANK: Record<SkillLevel, number> = { leads: 0, plays: 1, learning: 2 };

/** Why a person on the team is not on the list for a place, in words (never blocks anything). */
export function whyNot(
	row: Service,
	person: Person,
	slot: SlotKey,
	level: string | undefined,
	monthDays: ReadonlyMap<string, Set<string>>
): string {
	const info = SLOT_INFO[slot];
	if (isAway(row, person.rota)) return 'Away that day';
	if (isBusy(row, person.rota)) return 'Already on that Sunday';
	if (!mayCover(level)) return 'Not trained on this job yet';
	const words = [info.word.toLowerCase(), jobName(info.word).toLowerCase()];
	if (words.some((w) => person.prefs.never.toLowerCase().includes(w)))
		return 'Asked not to do this job';
	if (serviceFit(person.services, info.service) === 'no') return 'Does not do this service';
	if (
		overMonthly(
			monthMax(person.maxPerMonth),
			monthDays.get(monthKey(person.rota, row.date)),
			row.date
		)
	)
		return 'At their monthly limit';
	return 'Not suggested for this place';
}

const monthBounds = (date: string) => {
	const from = `${date.slice(0, 7)}-01`;
	const [y, m] = date.split('-').map(Number);
	const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
	return { from, to };
};

function wordsFor(c: Candidate): string[] {
	const out: string[] = [c.beside ? 'Still learning' : 'Trained'];
	if (c.standby) out.push('Standby that day');
	if (c.backup) out.push('Backup for this service');
	out.push(lastWords(c.lastServed));
	return out;
}

/** AV, Creative and the band, and beside them the places of the hub's own teams this person leads. */
export async function leadPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay
): Promise<LeadPart | null> {
	if (viewer.acting || day.date < day.today || !day.rows.length) return null;
	const [desks, own] = await Promise.all([
		deskPart(db, viewer, day),
		teamLeadSeats(db, viewer.roles, day.rows, day.today)
	]);
	if (!own.length) return desks;
	// Fill and change only: no team menu, no suggestions and no ask, so none of the desks' move.
	return {
		teams: desks?.teams ?? [],
		seats: { ...desks?.seats, ...Object.fromEntries(own.map((s) => [s.key, s])) },
		cards: desks?.cards ?? {}
	};
}

async function deskPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay
): Promise<LeadPart | null> {
	const settings = await getHubSettings(db);
	const band = bandOn(settings);
	const teams = leadTeams(viewer.roles, band);
	if (!teams.length) return null;
	const rota = teams.some((t) => t !== 'band');
	const month = monthBounds(day.date);
	const rowIds = day.rows.map((r) => r.id);
	const [window, people, training, progress, history, creativeRoles, asks, nudged, unanswered] =
		await Promise.all([
			rota ? servicesInRange(db, month.from, month.to) : ([] as Service[]),
			rota ? listPeople(db) : ([] as Person[]),
			rota ? listTraining(db) : ([] as Training[]),
			rota ? progressFor(db) : [],
			rota
				? coverHistory(db, day.today)
				: { lastServed: new Map<string, string>(), offers: new Map<string, number>() },
			teams.includes('creative') ? creativeRoleRows(db) : [],
			rota ? requestsFor(db, rowIds) : [],
			nudgedToday(db, rowIds, day.today),
			Promise.all(
				day.rows.map((r) => unansweredFor(db, r, { band: teams.includes('band') && band }))
			)
		]);
	const unansweredOf = new Map<string, Unanswered>(day.rows.map((r, i) => [r.id, unanswered[i]]));
	// A window with the day's own rows in it, whatever the month's read held.
	const rows = window.some((r) => r.date === day.date) ? window : [...window, ...day.rows];
	const steps = sundayStepCounts(progress);
	const creativePool = teams.includes('creative')
		? new Set(creativeTeam(people, training, creativeRoles, day.today).rota)
		: undefined;
	const monthDays = monthDaysOf(rows);
	const trainingOf = (p: Person) =>
		training.find((t) => t.name === p.full) ?? training.find((t) => t.name === p.rota);

	const seats: Record<string, LeadSeat> = {};
	const put = (s: LeadSeat) => (seats[s.key] = s);
	const preferred = new Map<string, string>();

	// ---- AV and Creative: the rota's own places ----
	if (rota) {
		const emptyCreative = new Set<string>();
		for (const r of day.rows)
			for (const k of allSlots(r.slots))
				if (isCreativeSlot(k) && r.slots[k] === '') emptyCreative.add(`${r.id}:${k}`);
		const run = (windowRows: Service[]) =>
			fillCandidates(windowRows, people, training, 99, steps, emptyCreative, history, creativePool);
		const open = run(rows);
		const plan = teams.includes('av')
			? draftPlan(await draftInput(db, day.today, 12)).filter(
					(s) => s.date.slice(0, 10) === day.date
				)
			: [];
		const lastOf = (name: string) => history.lastServed.get(name) ?? null;
		for (const r of day.rows) {
			for (const k of allSlots(r.slots)) {
				const v = r.slots[k];
				if (v === undefined || v === NOT_NEEDED) continue;
				const team = teamOfSlot(k) as PageTeam;
				if (!teams.includes(team)) continue;
				const fill =
					v === ''
						? open.find((f) => f.id === r.id && f.slot === k)
						: run(
								rows.map((x) => (x.id === r.id ? { ...x, slots: { ...x.slots, [k]: '' } } : x))
							).find((f) => f.id === r.id && f.slot === k);
				const cands = rankCandidates(
					(fill?.candidates ?? [])
						.filter((c) => c.name !== v)
						.map((c): LeadCandidate => ({
							name: c.name,
							label: c.name,
							why: wordsFor(c),
							lastServed: lastOf(c.name),
							learning: c.beside,
							warnings: []
						}))
				);
				const pool = people.filter((p) =>
					teamOfSlot(k) === 'creative'
						? creativePool
							? creativePool.has(p.rota)
							: onRotaFor(p, 'photo')
						: onRotaFor(p, 'tradSound')
				);
				const listed = new Set(cands.map((c) => c.name));
				const others: LeadOther[] = pool
					.filter((p) => !listed.has(p.rota) && p.rota !== v)
					.map((p) => ({
						name: p.rota,
						label: p.rota,
						why: whyNot(r, p, k, trainingOf(p)?.[SLOT_TRAINING[k]], monthDays)
					}));
				const ask = asks.filter((a) => a.serviceId === r.id && a.slot === k).at(-1);
				put({
					key: `${r.id}|${k}`,
					team,
					rowId: r.id,
					slot: k,
					band: null,
					person: v,
					candidates: cands,
					others,
					ask:
						// An ask on a place that is filled now is stale: the sheet says nothing of it.
						ask && !v && (ask.status === 'open' || ask.status === 'answering')
							? { id: ask.id, asked: ask.asked, status: ask.status }
							: null,
					pick: ''
				});
				const drafted = plan.find((s) => s.serviceId === r.id && s.slot === k)?.pick?.name;
				if (v === '' && drafted) preferred.set(`${r.id}|${k}`, drafted);
			}
		}
	}

	// ---- The band: its own seats ----
	if (teams.includes('band') && band) {
		const [services, monthServices, bandPeople, maxes, away] = await Promise.all([
			listBandServices(db, day.date, day.date),
			listBandServices(db, month.from, month.to),
			listBandPeople(db, { withContact: false }),
			rosterMaxes(db),
			liveAway(db, { from: month.from, to: month.to })
		]);
		const facts: FactPerson[] = bandPeople.members.map((m) => ({
			rota: m.rota,
			max: memberMax(m, { maxPerMonth: maxes.get(m.rota) ?? '' }),
			skills: m.skills
		}));
		const labelOf = new Map(bandPeople.members.map((m) => [m.rota, m.label]));
		const asService = (s: BandServiceView) => ({
			key: s.key,
			date: s.date,
			needed: s.needed,
			seats: s.seats.map((x) => ({
				positionId: x.positionId,
				seat: x.seat,
				person: x.person,
				optional: x.optional
			}))
		});
		const factServices = monthServices.map(asService);
		const draft = draftBand({
			services: services.map(asService),
			people: facts,
			away: away.filter((a) => facts.some((f) => f.rota === a.person))
		});
		for (const s of services) {
			if (!s.needed || !day.rows.some((r) => r.id === s.serviceId)) continue;
			const fs = factServices.find((f) => f.key === s.key)!;
			for (const x of s.seats) {
				const key = `${s.serviceId}|band:${x.slotId}`;
				const ranked = facts
					.filter((p) => p.skills[x.positionId] && p.rota !== x.person)
					.map((p) => {
						const warn = bandWarnings(
							factsFor({
								person: p,
								service: fs,
								positionId: x.positionId,
								seat: x.seat,
								services: factServices,
								away: away.filter((a) => a.person === p.rota)
							})
						).filter((w) => w.kind !== 'position' || p.skills[x.positionId] === 'learning');
						return { p, warn, blocked: warn.some((w) => w.kind === 'away' || w.kind === 'busy') };
					});
				const free = ranked
					.filter((r) => !r.blocked)
					.sort(
						(a, b) =>
							Number(a.warn.some((w) => w.kind === 'monthly')) -
								Number(b.warn.some((w) => w.kind === 'monthly')) ||
							LEVEL_RANK[a.p.skills[x.positionId]] - LEVEL_RANK[b.p.skills[x.positionId]] ||
							a.p.rota.localeCompare(b.p.rota)
					);
				const cands: LeadCandidate[] = free.map(({ p, warn }) => ({
					name: p.rota,
					label: labelOf.get(p.rota) ?? p.rota,
					why: [p.skills[x.positionId] === 'learning' ? 'Still learning' : 'Plays this'],
					lastServed: null,
					learning: p.skills[x.positionId] === 'learning',
					warnings: warn.map((w) => w.word)
				}));
				const listed = new Set(cands.map((c) => c.name));
				const others: LeadOther[] = facts
					.filter((p) => !listed.has(p.rota) && p.rota !== x.person)
					.map((p) => {
						const r = ranked.find((y) => y.p.rota === p.rota);
						return {
							name: p.rota,
							label: labelOf.get(p.rota) ?? p.rota,
							why: r
								? (r.warn.find((w) => w.kind === 'away' || w.kind === 'busy')?.word ??
									'Not suggested')
								: 'Not marked as playing this'
						};
					});
				put({
					key,
					team: 'band',
					rowId: s.serviceId,
					slot: null,
					band: { serviceKey: s.key, positionId: x.positionId, seat: x.seat, version: x.version },
					person: x.person,
					candidates: cands,
					others,
					ask: null,
					pick: ''
				});
				const d = draft.suggestions.find(
					(g) => g.serviceKey === s.key && g.positionId === x.positionId && g.seat === x.seat
				);
				if (!x.person && d) preferred.set(key, d.person);
			}
		}
	}

	// ---- Share the suggestions out, one person once a service row ----
	const openSeats = Object.values(seats).filter((s) => s.person === '' && s.candidates.length);
	const taken = new Map<string, Set<string>>();
	for (const s of Object.values(seats)) {
		if (!s.person) continue;
		const set = taken.get(s.rowId) ?? new Set<string>();
		set.add(s.person);
		taken.set(s.rowId, set);
	}
	const picks = sharePicks(
		openSeats.map((s) => ({
			key: s.key,
			rowId: s.rowId,
			candidates: s.candidates,
			prefer: preferred.get(s.key)
		})),
		taken
	);
	for (const [k, name] of picks) seats[k].pick = name;

	// ---- The team menu's facts ----
	const cards: Record<string, LeadCard> = {};
	for (const r of day.rows)
		for (const team of teams) {
			const mine = Object.values(seats).filter((s) => s.rowId === r.id && s.team === team);
			if (!mine.length) continue;
			const key = `${r.id}|${team}`;
			const at = nudged.get(key);
			cards[key] = {
				key,
				team,
				rowId: r.id,
				unanswered: unansweredOf.get(r.id)?.[team].length ?? 0,
				nudgedAt: at ? clockWords(at) : null,
				names: [...new Set(mine.map((s) => s.person).filter(Boolean))],
				room: can(viewer.roles, 'chat.post') ? ROOM_OF[team] : '',
				suggestions: mine.filter((s) => s.pick).length
			};
		}
	return { teams, seats, cards };
}
