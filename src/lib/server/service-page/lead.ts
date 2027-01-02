// What a leader sees added to the page (slice 6, docs/SERVICE-PAGE-PLAN.md section 5): who could
// take each place, the team menu's facts, and the suggestions. Streamed, so the page never waits
// for it. Returns null for anyone who leads no team here, on a past date, and for a guardian
// looking at a child's hub, so none of it is in anyone else's data. Full rota names appear only
// here, only for a leader of that team. Every write is another function: this part reads.
import {
	bandTypeOf,
	factsFor,
	slotWarnings as bandWarnings,
	type FactPerson,
	type SkillLevel
} from '#lib/band.js';
import { draftPlan } from '#lib/rota-draft.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { catalog, serviceIdOf, serviceKeyOf, serviceName } from '#lib/catalog.js';
import { creativeTeam, onRotaFor, slotTeam as teamOfSlot } from '#lib/rota-teams.js';
import {
	NOT_NEEDED,
	isCreativeSlot,
	type CreativeSlotKey,
	type Person,
	type Service,
	type Training
} from '#lib/rota-types.js';
import {
	SLOT_TRAINING,
	askedNotTo,
	isAway,
	isBusy,
	mayCover,
	monthDaysOf,
	monthKey,
	monthMax,
	overMonthly,
	slotWarnings,
	warningWord,
	type FillFacts
} from '#lib/slot-warnings.js';
import {
	ROOM_OF,
	lastWords,
	leadTeams,
	rankCandidates,
	sharePicks,
	type AddJob,
	type LeadCandidate,
	type LeadCard,
	type LeadOther,
	type LeadPart,
	type LeadSeat
} from '#lib/service-lead.js';
import type { SlotKey } from '#lib/rota-types.js';
import type { PageTeam } from '#lib/service-page.js';
import { allSlots, parseSlot, servicesOn, storedServices } from '#lib/slots.js';
import { dayPlaceUnused, wholeDayJob } from '#lib/teams.js';
import { can } from '#lib/capabilities.js';
import { draftBand } from '#lib/band-draft.js';
import { fillCandidates, serviceFit, type Candidate } from '../admin-fill.js';
import { coverHistory, fillFacts } from '../admin-data.js';
import { liveAway } from '../away-store.js';
import {
	bandOn,
	bandSeatStates,
	listBandPeople,
	listBandServices,
	listPositions,
	memberMax,
	rosterMaxes,
	type BandServiceView
} from '../band-rota.js';
import { pickList } from '../creative-rota.js';
import { creativeRoleRows } from '../creative-team.js';
import { guestFirstNames, holderFirst } from '../guest-names.js';
import { listShoots } from '../shoots.js';
import { shootCrew } from '#lib/shoots.js';
import { startOf } from '#lib/special-services.js';
import { seatNotes } from '../band-member.js';
import { recordInfo, recording, toldFor } from '../recorded-answers.js';
import { jobsOf } from '#lib/team.js';
import { listPeople, listTraining, servicesInRange, withTeamSeats } from '../db.js';
import { getHubSettings } from '../hub-settings.js';
import { draftInput } from '../rota-draft.js';
import { declinesFor, requestsFor, sundayStepCounts } from '../requests.js';
import { progressFor } from '../training-paths.js';
import {
	clockWords,
	nudgedToday,
	remindedAt,
	unansweredFor,
	type Unanswered
} from '../service-nudges.js';
import { teamLeadSeats } from '../team-seats.js';
import { seatTeams } from '../team-part.js';
import type { ServiceDay, ServiceViewer } from './context.js';

/** What a pick list says beside someone who has already said no to this team for the day. */
export const SAID_NO = "Said they can't that day";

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
	if (askedNotTo(person.prefs.never, info.word)) return 'Asked not to do this job';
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

/**
 * Why somebody already on a place is worth a second look, in the schedule's own words: away that day,
 * asked not to do this job, not trained yet. Two jobs on one day and a full month were said when they
 * were picked, and are often meant.
 */
const secondLook = (row: Service, slot: SlotKey, person: string, facts: FillFacts | undefined) =>
	slotWarnings({ person, row, slot, facts, days: undefined })
		.filter((w) => w !== 'busy')
		.map((w) => warningWord(w, row, person, slot));

const bandWords = (s: BandServiceView): string =>
	s.name || serviceName(serviceIdOf(s.kind === 'cont' ? 'cont' : 'trad'));

const monthBounds = (date: string) => {
	const from = `${date.slice(0, 7)}-01`;
	const [y, m] = date.split('-').map(Number);
	const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
	return { from, to };
};

function wordsFor(c: Candidate): string[] {
	const out: string[] = [c.beside ? 'Learning' : 'Trained'];
	if (c.standby) out.push('Standby that day');
	if (c.backup) out.push('Backup for this service');
	out.push(lastWords(c.lastServed));
	return out;
}

/**
 * Who said no on these rows, for one team's leader and no other: the latest no on each place nobody
 * has taken since, and everyone who said no to a place of that team.
 */
async function saidNo(db: D1Database, rows: readonly Service[]) {
	const declines = [
		...(
			await declinesFor(
				db,
				rows.map((r) => r.id)
			)
		).values()
	];
	return {
		on: (rowId: string, slot: string) =>
			declines.find((d) => d.serviceId === rowId && d.slot === slot)?.person ?? '',
		team: (rowId: string, team: string) =>
			new Set(
				declines
					.filter((d) => d.serviceId === rowId && teamOfSlot(d.slot) === team)
					.map((d) => d.person)
			)
	};
}
type SaidNo = Awaited<ReturnType<typeof saidNo>>;

/** People who said no are never suggested: they go under "Everyone else" with that said. */
function withNo(
	cands: LeadCandidate[],
	others: LeadOther[],
	no: ReadonlySet<string>
): Pick<LeadSeat, 'candidates' | 'others'> {
	if (!no.size) return { candidates: cands, others };
	return {
		candidates: cands.filter((c) => !no.has(c.name)),
		others: [
			...cands
				.filter((c) => no.has(c.name))
				.map((c) => ({ name: c.name, label: c.label, why: SAID_NO })),
			...others.map((o) => (no.has(o.name) ? { ...o, why: SAID_NO } : o))
		]
	};
}

/** The jobs of a team a rota row could still be given, one entry for each service it has. */
export function jobsToAdd(
	row: Service,
	team: string,
	slots: Record<string, string | undefined>
): AddJob[] {
	const parts = row.special
		? storedServices(row.slots).slice(0, 1)
		: servicesOn(row.slots, row.date);
	const has = (part: string, job: string) =>
		Object.entries(slots).some(([k, v]) => {
			const p = parseSlot(k);
			return p?.part === part && p.job === job && v !== undefined && v !== NOT_NEEDED;
		});
	return catalog()
		.jobs.filter((j) => j.team === team && !j.retired)
		.flatMap((j) =>
			wholeDayJob(j, row.special)
				? [{ part: 'day', job: j.key, label: `${j.name}, all day` }]
				: parts.map((name) => ({
						part: serviceKeyOf(name) as string,
						job: j.key,
						label: row.special ? j.name : `${j.name}, ${serviceName(name, row.date)}`
					}))
		)
		.filter((x) => !has(x.part, x.job));
}

/** AV, Creative and the band, and beside them the places of the hub's own teams this person leads. */
export async function leadPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay
): Promise<LeadPart | null> {
	if (viewer.acting || day.date < day.today || !day.rows.length) return null;
	const noP = saidNo(db, day.rows);
	const ownTeams = seatTeams(viewer.roles);
	const recP = recording(
		db,
		day.rows.map((r) => r.id),
		viewer.person
	);
	const [desks, own, no, teamRows, rec] = await Promise.all([
		deskPart(db, viewer, day, noP, recP),
		teamLeadSeats(db, viewer.roles, day.rows, day.today),
		noP,
		ownTeams.length ? withTeamSeats(db, day.rows) : [],
		recP
	]);
	if (!own.length && !ownTeams.length) return desks;
	const add: Record<string, AddJob[]> = { ...desks?.add };
	for (const r of teamRows)
		for (const t of ownTeams) add[`${r.id}|${t}`] = jobsToAdd(r, t, { ...r.teamSlots });
	if (!own.length && !desks && !Object.values(add).some((a) => a.length)) return null;
	// Fill and change only: no team menu, no suggestions and no ask, so none of the desks' move.
	return {
		teams: desks?.teams ?? [],
		seats: {
			...desks?.seats,
			...Object.fromEntries(
				own.map((s) => {
					const said = s.person ? '' : no.on(s.rowId, s.slot!);
					return [
						s.key,
						{
							...s,
							...withNo(s.candidates, s.others, no.team(s.rowId, s.team)),
							saidNo: said,
							...rec(s.rowId, s.slot!, s.person || said, [s.team])
						}
					];
				})
			)
		},
		cards: desks?.cards ?? {},
		add
	};
}

async function deskPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay,
	noP: Promise<SaidNo>,
	recP: ReturnType<typeof recording>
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
	const known = rota ? fillFacts(people, training) : {};
	const trainingOf = (p: Person) =>
		training.find((t) => t.name === p.full) ?? training.find((t) => t.name === p.rota);

	const seats: Record<string, LeadSeat> = {};
	const put = (s: LeadSeat) => (seats[s.key] = s);
	const preferred = new Map<string, string>();
	const add: Record<string, AddJob[]> = {};
	const [no, rec] = await Promise.all([noP, recP]);
	// Who holds Photo or Video on the date's shoots: said beside an empty place, never written to the rota.
	const shoots = rota
		? (await listShoots(db).catch(() => [])).filter((s) => s.date === day.date)
		: [];
	const crewNames = shoots.length
		? await guestFirstNames(
				db,
				shoots.flatMap((s) => s.claims.map((c) => c.person))
			)
		: new Map<string, string>();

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
			const at = r.special ? startOf(r.note) : null;
			const crewUsed = new Map<string, number>();
			for (const t of teams)
				if (t !== 'band') add[`${r.id}|${t}`] = jobsToAdd(r, t, { ...r.slots });
			for (const k of allSlots(r.slots, r.date)) {
				const v = r.slots[k];
				if (v === undefined || v === NOT_NEEDED || dayPlaceUnused(k, v, r.special)) continue;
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
				const job = parseSlot(k)?.job;
				const listed = new Set(cands.map((c) => c.name));
				const rest = pool.filter((p) => !listed.has(p.rota) && p.rota !== v);
				// The rota takes only these for the job (`allowedFor`, av-rota.ts): nobody else is offered.
				const allowed =
					team === 'creative'
						? new Set(pickList(people, training, job as CreativeSlotKey))
						: new Set(
								rest.filter((p) => mayCover(trainingOf(p)?.[SLOT_TRAINING[k]])).map((p) => p.rota)
							);
				const others: LeadOther[] = rest
					.filter((p) => allowed.has(p.rota))
					.map((p) => ({
						name: p.rota,
						label: p.rota,
						why: whyNot(r, p, k, trainingOf(p)?.[SLOT_TRAINING[k]], monthDays)
					}));
				const untrained = rest.filter((p) => !allowed.has(p.rota)).map((p) => p.rota);
				const check = secondLook(r, k, v, known[v]);
				let onShoot = '';
				if (v === '' && (job === 'photo' || job === 'video')) {
					const n = crewUsed.get(job) ?? 0;
					const who = shootCrew(shoots, { date: r.date, special: r.special, at }, job)[n];
					if (who) {
						crewUsed.set(job, n + 1);
						onShoot = holderFirst(who, crewNames);
					}
				}
				const ask = asks.filter((a) => a.serviceId === r.id && a.slot === k).at(-1);
				put({
					key: `${r.id}|${k}`,
					team,
					rowId: r.id,
					slot: k,
					band: null,
					person: v,
					...withNo(cands, others, no.team(r.id, team)),
					...(untrained.length ? { untrained } : {}),
					...(check.length ? { check } : {}),
					ask:
						// An ask on a place that is filled now is stale: the sheet says nothing of it.
						ask && !v && (ask.status === 'open' || ask.status === 'answering')
							? { id: ask.id, asked: ask.asked, status: ask.status }
							: null,
					pick: '',
					...(onShoot ? { onShoot } : {}),
					saidNo: v ? '' : no.on(r.id, k),
					...rec(
						r.id,
						k,
						v || no.on(r.id, k),
						// One answer covers everything they do for the desks that day.
						v ? jobsOf(r, v).map((j) => teamOfSlot(j.slot)) : [team]
					)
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
		const [notes, told, states, positions] = await Promise.all([
			seatNotes(db, services),
			toldFor(db),
			bandSeatStates(db, services),
			listPositions(db)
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
			const cant = (x: (typeof s.seats)[number]) =>
				!!x.person && states[`${s.key}|${x.positionId}|${x.seat}`] === 'cant';
			const bandNo = new Set(s.seats.filter(cant).map((x) => x.person));
			if (bandTypeOf(s.key) !== 'special')
				(add[`${s.serviceId}|band`] ??= []).push(
					...positions
						.filter((p) => !s.seats.some((x) => x.positionId === p.id))
						.map((p) => ({ part: s.key, job: p.id, label: `${p.name}, ${bandWords(s)}` }))
				);
			for (const x of s.seats) {
				const key = `${s.serviceId}|band:${x.slotId}`;
				const warningsOf = (p: FactPerson) =>
					bandWarnings(
						factsFor({
							person: p,
							service: fs,
							positionId: x.positionId,
							seat: x.seat,
							services: factServices,
							away: away.filter((a) => a.person === p.rota)
						})
					);
				const ranked = facts
					.filter((p) => p.skills[x.positionId] && p.rota !== x.person)
					.map((p) => {
						const warn = warningsOf(p).filter(
							(w) => w.kind !== 'position' || p.skills[x.positionId] === 'learning'
						);
						return { p, warn, blocked: warn.some((w) => w.kind === 'away' || w.kind === 'busy') };
					});
				const holder = cant(x) ? undefined : facts.find((p) => p.rota === x.person);
				const check = holder
					? warningsOf(holder)
							.filter(
								(w) => w.kind === 'away' || (w.kind === 'position' && !holder.skills[x.positionId])
							)
							.map((w) => w.word)
					: [];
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
					why: [p.skills[x.positionId] === 'learning' ? 'Learning' : 'Plays this'],
					lastServed: null,
					learning: p.skills[x.positionId] === 'learning',
					// The first word already says they are learning it.
					warnings: warn.filter((w) => w.kind !== 'position').map((w) => w.word)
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
					...withNo(cands, others, bandNo),
					...(check.length ? { check } : {}),
					ask: null,
					pick: '',
					saidNo: cant(x) ? (labelOf.get(x.person) ?? x.person) : '',
					...(x.person
						? {
								answers: x.person,
								record: recordInfo(
									notes[`${s.key}|${x.positionId}|${x.seat}`],
									told(['band']),
									x.person === viewer.person
								)
							}
						: {})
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
			const waiting = unansweredOf.get(r.id)?.[team] ?? [];
			const reminded = waiting
				.map((p) => [p, remindedAt(nudged.get(key), p)])
				.filter(([, at]) => at);
			const last = reminded
				.map(([, at]) => at)
				.sort()
				.at(-1);
			cards[key] = {
				key,
				team,
				rowId: r.id,
				unanswered: waiting.length,
				nudgedAt: last ? clockWords(last) : null,
				reminded: Object.fromEntries(reminded.map(([p, at]) => [p, clockWords(at)])),
				names: [...new Set(mine.map((s) => s.person).filter(Boolean))],
				room: can(viewer.roles, 'chat.post') ? ROOM_OF[team] : '',
				suggestions: mine.filter((s) => s.pick).length
			};
		}
	return { teams, seats, cards, add };
}
