// The people chat draws (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): faces, names, chips, the people
// column's groups and the profile card. It owns NO privacy rules of its own: everything comes from
// the team directory's own loader and faces (`loadDirectory`, `loadFaces` in profiles.ts), so a
// hidden picture or hidden words, a photo an under-18 has not allowed, and contact details someone
// has not shared never reach chat either. It touches no chat_* table (chat.ts owns those).
//
// What leaves for a page is keyed by an opaque id (`personKeyOf`), never the Roster name:
//  - everyone in chat gets the first name and last initial, the chip ("Leader" or a team, never
//    Youth, which could hint at age) and the group they sit under in the people column;
//  - only a viewer with `team.directory` gets faces, the card's words (bio, what they do, a fact,
//    jobs, role tags) and the contact details the directory itself would show, plus the link;
//  - while chatMinors is off, a young person is in no room, so they are left out entirely. With
//    it on, they look like anyone else (the directory already shows nothing that tells age).
import { can, mayLead, type AnyRole } from '#lib/capabilities.js';
import { ROOM_TEAMS, leadersRoomTeam } from '#lib/chat.js';
import { faceKey, type DirectoryPerson, type Face, type Faces } from '#lib/profiles.js';
import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
import { getHubSettings } from './hub-settings.js';
import { minorKey } from '#lib/minors.js';
import { chipsFor, isNewcomer, nameTone, topChip, type RoleChip } from '#lib/chat-roles.js';
import { chatMinorsNow } from './minors.js';
import { loadDirectory, loadFaces } from './profiles.js';
import { guestLeaders, type GuestLeader } from './chat-leaders.js';
import { statusesFor } from './chat-notify.js';
import { personKeyOf, shortLabel } from './teams-screen.js';
import { todayIso } from './db.js';
import { GUARDIAN_TABLE } from './guardians.js';
import { keptWhile } from './timing.js';
import type { OkAccess } from './chat.js';

import type { ChatCard } from '#lib/chat.js';
export type { ChatCard };

export interface ChatPerson {
	/** Opaque (`personKeyOf`): what pages, presence and the Message button use. */
	pid: string;
	/** First name and last initial ("Pat S."); the first name alone where there is one word. */
	name: string;
	first: string;
	chip: string;
	leader: boolean;
	/** The teams they lead (a coordinator leads AV): a Leaders room lists its own team's leads. */
	leads: TeamId[];
	teams: TeamId[];
	/** Role chips (docs/REFERENCE.md "Team chat"): directory viewers get them all, others the top one. */
	chips: RoleChip[];
	/** The top role's colour token (never red or green), null when there is none. */
	tone: string | null;
	/** Their own words ('' when none): never dates, never away. */
	status: string;
	/** Directory viewers only. */
	face: Face | null;
	card: ChatCard | null;
}

/**
 * The directory, faces and young people. Kept in the Worker until one of the tables they come from
 * changes (`keptWhile`, timing.ts), so a hidden picture, a new role or a guardian link counts at the
 * next request anywhere. It was kept for a minute before, and the "who is here" ping comes every
 * minute, so nearly every ping built it again (docs/PERFORMANCE.md "Full pass, 2026-12-19").
 */
interface Base {
	dir: DirectoryPerson[];
	faces: Faces;
	minors: Set<string>;
	pids: Map<string, string>;
	/** Chat leaders off the Roster (a Worship leader), keyed `guest:<id>`. */
	guests: (GuestLeader & { pid: string })[];
	/** When each newcomer was first seen (`newcomer_welcome`); the clock is read per request. */
	firsts: { person: string; first_seen: string }[];
}

/** Every table `build` reads; chat-people.spec.ts fails when one is missing. */
export const CHAT_PEOPLE_TABLES = [
	'people',
	'training',
	'job_marks',
	'meta',
	'services',
	'away',
	'away_dates',
	'documents',
	'av_leaders',
	'profiles',
	'role_grants',
	'team_members',
	'minors',
	GUARDIAN_TABLE,
	'newcomer_welcome',
	'av_people',
	'user'
] as const;

// The day is part of the key: who is under 18 and who is on a team by a past job depend on it.
const base = (db: D1Database, salt: string): Promise<Base> =>
	keptWhile(db, `chat-people:${todayIso()}:${salt.length.toString(36)}`, CHAT_PEOPLE_TABLES, () =>
		build(db, salt)
	);

async function build(db: D1Database, salt: string): Promise<Base> {
	const [dir, faces, minors, guestList, firsts] = await Promise.all([
		// moderate false: the hidden flags are for coordinators on /my/team, never for chat.
		loadDirectory(db, { person: '', moderate: false }),
		loadFaces(db).catch(() => ({}) as Faces),
		chatMinorsNow(db),
		guestLeaders(db),
		db
			.prepare(`SELECT person, first_seen FROM newcomer_welcome ORDER BY first_seen DESC LIMIT 200`)
			.all<{ person: string; first_seen: string }>()
			.then((r) => r.results)
			.catch(() => [] as { person: string; first_seen: string }[])
	]);
	const pids = new Map<string, string>();
	await Promise.all(dir.map(async (d) => pids.set(d.rota, await personKeyOf(salt, d.rota))));
	const guests = await Promise.all(
		guestList.map(async (g) => ({ ...g, pid: await personKeyOf(salt, g.key) }))
	);
	return { dir, faces, minors: new Set(minors.keys()), pids, guests, firsts };
}

/**
 * A chat leader: a Setup C10 coordinator, or someone whose team lead role gives chat.oversee (every
 * team's lead: Worship and Creative). Asked of the capability map, never of a role name.
 */
const isLeader = (d: DirectoryPerson) =>
	d.coordinator || d.leads.some((t) => can([`${t}:lead` as AnyRole], 'chat.oversee'));

/** The teams someone leads (a coordinator leads AV, whatever the directory's team rows say). */
const leadsOf = (d: DirectoryPerson): TeamId[] =>
	d.coordinator && !d.leads.includes('av') ? ['av', ...d.leads] : [...d.leads];

const chipOf = (d: DirectoryPerson) => {
	if (isLeader(d)) return 'Leader';
	const t = d.teams.find((x) => x !== 'youth');
	return t ? TEAM_LABELS[t] : '';
};

/**
 * Everyone chat may draw, keyed by Roster name (server side), built from the directory. The
 * viewer's roles decide whether faces and card words come along (`team.directory`).
 */
export async function chatPeople(
	db: D1Database,
	viewer: { roles: readonly AnyRole[] },
	salt: string,
	now = new Date()
): Promise<Map<string, ChatPerson>> {
	const bP = base(db, salt);
	const [b, s, statuses] = await Promise.all([
		bP,
		getHubSettings(db),
		// Read every time: people change these often, and they end by the clock.
		bP
			.then((x) =>
				statusesFor(
					db,
					x.dir.map((d) => d.rota)
				)
			)
			.catch(() => new Map<string, string>())
	]);
	const fresh = new Set(b.firsts.filter((f) => isNewcomer(f.first_seen, now)).map((f) => f.person));
	const directory = can(viewer.roles, 'team.directory');
	const out = new Map<string, ChatPerson>();
	// A leader off the Roster is drawn once, under their own sign-in key (below), never also under the
	// directory's shown name, which no presence, mention or message could ever reach.
	const guestNames = new Set(b.guests.map((g) => shortLabel(g.name)));
	for (const d of b.dir) {
		// Off the Roster `rota` may carry a number, so the shown name is checked too: it may be the same
		// young person under a second address.
		if (!s.chatMinors && (b.minors.has(minorKey(d.rota)) || b.minors.has(minorKey(d.name))))
			continue;
		if (d.offRoster && guestNames.has(shortLabel(d.name))) continue;
		const name = shortLabel(d.name);
		const all = chipsFor({
			leaderTags: isLeader(d) ? (d.tags.length ? d.tags : ['Leader']) : [],
			teams: d.teams.filter((t) => t !== 'youth'),
			jobs: d.jobs,
			isNew: fresh.has(d.rota)
		});
		const top = topChip(all);
		out.set(d.rota, {
			pid: b.pids.get(d.rota) ?? '',
			name,
			first: name.split(' ')[0] ?? name,
			chip: chipOf(d),
			leader: isLeader(d),
			leads: leadsOf(d),
			teams: d.teams.filter((t) => t !== 'youth' || s.youthAccount),
			// Everyone sees the teams a person is on (the member list shows them); the rest of the
			// chips (jobs, "New") stay for directory viewers.
			chips: directory
				? all
				: [...(top ? [top] : []), ...all.filter((c) => c.kind === 'team' && c !== top)],
			tone: nameTone(all),
			status: statuses.get(d.rota) ?? '',
			face: directory ? (b.faces[faceKey(d.rota)] ?? null) : null,
			card: directory
				? {
						tags: d.tags,
						teams: d.teams.filter((t) => t !== 'youth').map((t) => TEAM_LABELS[t]),
						jobs: d.jobs.map((j) => `${j.label}${j.level === 'training' ? ' (learning)' : ''}`),
						bio: d.bio,
						does: d.does,
						fact: d.fact,
						email: d.email,
						phone: d.phone,
						href: `/my/team/people?who=${encodeURIComponent(d.rota)}`
					}
				: null
		});
	}
	// Leaders off the Roster have no directory entry (and the directory never lists them), so they
	// get a chat person only: first name and last initial, the Leader chip, no face, no card, no
	// contact. A young person cannot be one (no Roster row, so never in the minors set).
	for (const g of b.guests) {
		if (out.has(g.key)) continue;
		const name = shortLabel(g.name);
		out.set(g.key, {
			pid: g.pid,
			name,
			first: name.split(' ')[0] ?? name,
			chip: 'Leader',
			leader: true,
			leads: (['worship', 'creative'] as const).filter((t) => mayLead(g.roles, t)),
			teams: [],
			chips: [{ kind: 'leader', label: 'Leader', tone: 'acc', filled: true }],
			tone: 'acc',
			status: '',
			face: null,
			card: null
		});
	}
	return out;
}

/**
 * Who the "New message" picker offers: adults only, ALWAYS (whatever chatMinors says), never the
 * viewer. A young person is simply not in the list; the server refuses them anyway (`openDm`).
 */
export async function dmCandidates(
	db: D1Database,
	viewer: { key: string; roles: readonly AnyRole[] },
	salt: string,
	now = new Date()
): Promise<{ pid: string; name: string; chip: string; face: Face | null }[]> {
	const [b, people] = await Promise.all([base(db, salt), chatPeople(db, viewer, salt, now)]);
	return [...people]
		.filter(([k]) => k !== viewer.key && !b.minors.has(minorKey(k)))
		.map(([, p]) => ({ pid: p.pid, name: p.name, chip: p.chip, face: p.face }))
		.sort((x, y) => x.name.localeCompare(y.name, 'en-US'));
}

/** The leaders of one team a direct message may go to, by first name: adults only, never the viewer. */
export async function teamLeadPids(
	db: D1Database,
	viewer: { key: string; roles: readonly AnyRole[] },
	salt: string,
	team: string
): Promise<{ pid: string; name: string }[]> {
	const [b, people] = await Promise.all([base(db, salt), chatPeople(db, viewer, salt)]);
	return [...people]
		.filter(([k, p]) => k !== viewer.key && p.leads.includes(team) && !b.minors.has(minorKey(k)))
		.map(([, p]) => ({ pid: p.pid, name: p.first }));
}

/** The pid and chip each writer's messages carry. */
export const messagePeople = (people: ReadonlyMap<string, ChatPerson>) =>
	new Map([...people].map(([k, p]) => [k, { pid: p.pid, chip: p.chip }]));

/** The Roster name behind an opaque id, among the people chat may draw; null when unknown. */
export function resolvePid(people: ReadonlyMap<string, ChatPerson>, pid: unknown): string | null {
	if (typeof pid !== 'string' || !/^[0-9a-f]{20}$/.test(pid)) return null;
	for (const [k, p] of people) if (p.pid === pid) return k;
	return null;
}

/** One person as a page gets them (no Roster name). */
export type PagePerson = Omit<ChatPerson, 'teams' | 'leader' | 'leads'> & { group: string };

export interface PeopleGroup {
	key: string;
	label: string;
	people: PagePerson[];
}

/**
 * The people column for one room, grouped: Leaders first, then each team in rail order, then
 * anyone else, each with a count. Only people who can read the room by its own rule: a team's
 * people (and leaders) for a team room, the crew for a Sunday room, the members of a direct
 * message, leaders for Leaders, everyone for an Everyone room. Threads have no column.
 */
export function roomPeople(
	people: ReadonlyMap<string, ChatPerson>,
	a: OkAccess,
	viewerKey: string
): PeopleGroup[] {
	const keys = roomKeys(people, a, viewerKey);
	const seen = new Set<string>();
	const groups = new Map<string, PeopleGroup>();
	const order = ['leaders', ...(a.team ? [a.team] : []), ...ROOM_TEAMS, 'team'];
	for (const k of keys) {
		const p = people.get(k);
		if (!p || seen.has(k)) continue;
		seen.add(k);
		const g = p.leader
			? 'leaders'
			: a.team && p.teams.includes(a.team)
				? a.team
				: (p.teams.find((t) => t !== 'youth') ?? 'team');
		const label = g === 'leaders' ? 'Leaders' : g === 'team' ? 'Team' : TEAM_LABELS[g as TeamId];
		const list = groups.get(g) ?? { key: g, label, people: [] };
		list.people.push({
			pid: p.pid,
			name: p.name,
			first: p.first,
			chip: p.chip,
			chips: p.chips,
			tone: p.tone,
			status: p.status,
			face: p.face,
			card: p.card,
			group: g
		});
		groups.set(g, list);
	}
	return order
		.filter((g, i) => order.indexOf(g) === i && groups.has(g))
		.map((g) => {
			const list = groups.get(g)!;
			list.people.sort((x, y) => x.name.localeCompare(y.name, 'en-US'));
			return list;
		});
}

/** The Roster names of the people who can read a room, among those chat may draw. Server side. */
export function roomKeys(
	people: ReadonlyMap<string, ChatPerson>,
	a: OkAccess,
	viewerKey: string
): string[] {
	let keys: string[];
	if (a.kind === 'dm') keys = a.dm?.members ?? [];
	else if (a.kind === 'sunday') keys = [...(a.crew?.crew ?? []), ...leaderKeys(people)];
	else if (a.kind === 'leaders') {
		// Each Leaders room is its own team's leads (`mayLead`), so its list is too.
		const t = leadersRoomTeam(a.roomId);
		keys = [...people].filter(([, p]) => t !== null && p.leads.includes(t)).map(([k]) => k);
	} else if (a.kind === 'ask') keys = [...leaderKeys(people), ...(a.ask?.mine ? [viewerKey] : [])];
	else if (a.kind === 'thread') keys = [];
	else if (a.team) {
		const t = a.team;
		keys = [...people].filter(([, p]) => p.leader || p.teams.includes(t)).map(([k]) => k);
	} else keys = [...people.keys()];
	return [...new Set(keys)].filter((k) => people.has(k));
}

const leaderKeys = (people: ReadonlyMap<string, ChatPerson>) =>
	[...people].filter(([, p]) => p.leader).map(([k]) => k);
