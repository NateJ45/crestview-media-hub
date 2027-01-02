// Who is asking: the capabilities, audience tokens and owner name every index query filters
// on in SQL, plus what ranking boosts (their jobs, the room they serve next).
import { CAPABILITY_NAMES, can, type AnyRole } from '#lib/capabilities.js';
import { audienceChoices, fitsReader } from '#lib/announcements.js';
import { roomFor } from '#lib/catalog.js';
import { specialRoom } from '#lib/slots.js';
import { jobsOf } from '#lib/team.js';
import { listPeople, listTraining, sundaysFor } from '../db.js';
import { readerFor } from '../announcements.js';
import { personalReader } from '../meetings.js';
import { marksTeams } from '../person-edit.js';
import { jobKey } from './indexers.js';
import { readableTeams } from '#lib/events.js';
import { youthAccountOn } from '../hub-settings.js';
import { chatSearchTokens } from '../chat.js';

export interface QueryViewer {
	roles: readonly AnyRole[];
	/** Rota name; null for church staff, worship guests and editors off the rota. */
	rota: string | null;
	today: string;
	/**
	 * Who this person is in team chat (server/chat.ts `viewerOf`: personKey and the rota name).
	 * Absent (tests, older callers): the rota name stands in for both.
	 */
	chat?: { key: string; rota: string | null };
}

export interface Scope {
	roles: readonly AnyRole[];
	rota: string | null;
	today: string;
	/** The four values every query binds: JSON capabilities, JSON tokens, owner, today. */
	caps: string;
	auds: string;
	owner: string;
	/** Ranking only. */
	jobs: string[];
	nextJobs: string[];
	nextRooms: string[];
}

/** Capabilities a row may ask for (or ask the absence of) as an extra token. */
const TOKEN_CAPS = ['checklists.edit', 'checklists.use', 'rota.read', 'team.enter'] as const;

export async function scopeFor(db: D1Database, v: QueryViewer): Promise<Scope> {
	const caps = CAPABILITY_NAMES.filter((c) => can(v.roles, c));
	const onTeam = can(v.roles, 'team.enter');
	const rota = onTeam ? v.rota : null;
	const auds: string[] = TOKEN_CAPS.map((c) => `${can(v.roles, c) ? 'has' : 'lacks'}:${c}`);
	// Worship-team courses open to the team and the worship roles (courseVisibleTo).
	if (onTeam || can(v.roles, 'worship.enter')) auds.push('course:worship');

	// A job's panel on People opens for whoever leads its team, so its row asks for that team's token.
	for (const t of marksTeams(v.roles)) auds.push(`lead:${t}`);

	// Everything a scope is made of is read at once; what each read says is used below, in order.
	const youthP = can(v.roles, 'events.read') ? youthAccountOn(db).catch(() => false) : false;
	const chatP = can(v.roles, 'chat.read')
		? chatSearchTokens(db, {
				key: v.chat?.key ?? v.rota ?? '',
				rota: v.chat ? v.chat.rota : v.rota,
				roles: v.roles
			})
		: [];
	const ownP = rota
		? Promise.all([sundaysFor(db, rota, v.today, 6), listTraining(db), listPeople(db)])
		: null;
	for (const p of [youthP, chatP, ownP]) if (p instanceof Promise) p.catch(() => {});
	const [reader, meetingReader] = await Promise.all([
		onTeam || can(v.roles, 'worship.enter') || can(v.roles, 'news.edit')
			? readerFor(db, v.rota, v.roles, v.today)
			: null,
		can(v.roles, 'notices.read') ? personalReader(db, v.rota, v.roles, v.today) : null
	]);
	for (const a of audienceChoices()) {
		if (reader && fitsReader(a.value, reader)) auds.push(`news:${a.value}`);
		if (meetingReader && (can(v.roles, 'meetings.edit') || fitsReader(a.value, meetingReader)))
			auds.push(`meeting:${a.value}`);
	}

	// Events: one token per team whose events this person reads (src/lib/events.ts).
	if (can(v.roles, 'events.read'))
		for (const t of readableTeams(v.roles, await youthP)) auds.push(`event:${t}`);

	// Team chat (step 4): `chat:on` while chat is open to this person, and `chat:<room>` for each
	// room they may open right now, from the same doors as accessForRoom (server/chat.ts). Empty
	// while teamChat is off and for a young person while chatMinors is off.
	auds.push(...(await chatP));

	const jobs = new Set<string>();
	const nextJobs: string[] = [];
	const nextRooms: string[] = [];
	if (rota && ownP) {
		const [next, training, people] = await ownP;
		const me = people.find((p) => p.rota === rota);
		const t = training.find((x) => x.name === me?.full || x.name === rota);
		if (t)
			for (const [job, level] of [
				['camera', t.camera],
				['sound', t.sound],
				['pp', t.pro],
				['stream', t.stream]
			] as const)
				if (/^(trained|training)$/i.test(level.trim())) jobs.add(job === 'camera' ? 'cam' : job);
		const row = next.find((m) => m.jobs.length > 0 && !m.away);
		if (row)
			for (const j of jobsOf(row.service, rota)) {
				nextJobs.push(jobKey(j.role));
				jobs.add(jobKey(j.role));
				const room = row.service.special
					? specialRoom(row.service)
					: j.service === 'Both services'
						? ''
						: roomFor(j.service, row.service);
				if (room) nextRooms.push(room);
			}
	}

	return {
		roles: v.roles,
		rota,
		today: v.today,
		caps: JSON.stringify(caps),
		auds: JSON.stringify(auds),
		owner: rota ?? '',
		jobs: [...jobs],
		nextJobs: [...new Set(nextJobs)],
		nextRooms: [...new Set(nextRooms)]
	};
}

/**
 * The visibility rule, in SQL, for a table aliased `t` with columns cap, aud, owner. Binds
 * ?2 capabilities, ?3 tokens, ?4 owner. Every read of the index goes through this.
 */
export const visible = (t: string) =>
	`${t}.cap IN (SELECT value FROM json_each(?2))
	 AND NOT EXISTS (SELECT 1 FROM json_each(${t}.aud) WHERE value NOT IN (SELECT value FROM json_each(?3)))
	 AND (${t}.owner = '' OR ${t}.owner = ?4)`;

/** `visible` plus the row's last day, binding ?5 today. */
export const visibleUnit = (t: string) => `${visible(t)} AND (${t}.until = '' OR ${t}.until >= ?5)`;
