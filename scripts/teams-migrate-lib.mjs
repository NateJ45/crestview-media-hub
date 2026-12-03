// The pure parts of scripts/teams-migrate.mjs (docs/TEAMS-PLAN.md step 6), split out so they are
// tested (src/lib/server/teams-migrate.spec.ts) without the remote database. Rows go in, plans and
// SQL text come out; nothing in here reads a file, a clock or D1. The script runs the SQL.
//
// Three jobs:
//   grants  copy each live old grant (worship, worshipLead, creativeLead, youthCreator,
//           youthApprover) into team_members (source 'migrated'), verify, then archive the grant
//   seed    make everyone who worked on the social desk or a shoot lately a stored Creative member
//   check   who could open a capability before and after a proposed row, and who used it lately
//
// It imports the hub's own rules (teams.ts, access.ts), so Node must resolve '#lib/' to the .ts
// files: scripts/teams-migrate.mjs registers the same hook as scripts/library-import.mjs.
import { CAPABILITIES } from '../src/lib/capabilities.ts';
import { accessFor, parseCoordinators } from '../src/lib/server/access.ts';
import { derivedFrom, derivedSince } from '../src/lib/teams.ts';

export const MIGRATOR = 'Teams migration';
export const SEEDER = 'Teams seed';

/**
 * The five old grants and the team row each becomes. Frozen here on purpose: the accessFor
 * fallback in the hub goes after this release, and this table must outlive it.
 */
export const OLD_GRANTS = {
	worship: { team: 'worship', level: 'member' },
	worshipLead: { team: 'worship', level: 'lead' },
	creativeLead: { team: 'creative', level: 'lead' },
	youthCreator: { team: 'youth', level: 'member' },
	youthApprover: { team: 'youth', level: 'lead' }
};
export const OLD_GRANT_NAMES = Object.keys(OLD_GRANTS);

// ---------- small helpers ----------

/** A SQL string literal (null becomes NULL). */
export function sqlString(s) {
	return s === null || s === undefined
		? 'NULL'
		: `'${String(s).replace(/\0/g, '').replace(/'/g, "''")}'`;
}

const norm = (s) =>
	String(s ?? '')
		.trim()
		.toLowerCase();
const rank = (level) => (level === 'lead' ? 1 : 0);
const memberKey = (kind, subject, team) => `${kind}|${norm(subject)}|${team}`;

/** What the audit and the screen may say about a row: never an address. */
export function whoOf(row) {
	return row.kind === 'email' ? row.name || 'someone off the rota' : norm(row.subject);
}

/** The audit row, shaped exactly as server/db.ts `audit` writes it. */
export function auditSql(now, who, action, detail) {
	return `INSERT INTO audit (at, who, action, detail) VALUES (${sqlString(now)}, ${sqlString(who)}, ${sqlString(action)}, ${sqlString(JSON.stringify(detail))});`;
}

// ---------- grants ----------

/** Reads: the live old grants and the live team rows. */
export const GRANTS_QUERY = `SELECT id, subject, kind, role, name FROM role_grants WHERE revoked_at IS NULL AND role IN (${OLD_GRANT_NAMES.map(sqlString).join(', ')}) ORDER BY id`;
export const MEMBERS_QUERY = `SELECT id, subject, kind, team, level FROM team_members WHERE revoked_at IS NULL ORDER BY id`;

/**
 * What to write so that every live old grant has its team row. Two grants for one person and
 * team (worship and worshipLead) make one row at the higher level. A live team row that
 * already exists is left alone, or raised when the grant is higher. Nothing is lowered.
 */
export function planGrants(grants, members) {
	const want = new Map();
	for (const g of grants) {
		const m = OLD_GRANTS[g.role];
		if (!m) continue;
		const k = memberKey(g.kind, g.subject, m.team);
		const w = want.get(k) ?? {
			kind: g.kind,
			subject: norm(g.subject),
			team: m.team,
			level: 'member',
			name: null,
			grantIds: []
		};
		if (rank(m.level) > rank(w.level)) w.level = m.level;
		if (!w.name && g.name) w.name = g.name;
		w.grantIds.push(g.id);
		want.set(k, w);
	}
	const live = new Map(members.map((m) => [memberKey(m.kind, m.subject, m.team), m]));
	const plan = { inserts: [], raises: [], skips: [], grantIds: [] };
	for (const w of [...want.values()].sort((a, b) =>
		memberKey(a.kind, a.subject, a.team).localeCompare(memberKey(b.kind, b.subject, b.team))
	)) {
		const have = live.get(memberKey(w.kind, w.subject, w.team));
		if (!have) plan.inserts.push(w);
		else if (rank(w.level) > rank(have.level))
			plan.raises.push({ ...w, id: have.id, from: have.level });
		else plan.skips.push(w);
		plan.grantIds.push(...w.grantIds);
	}
	plan.grantIds.sort((a, b) => a - b);
	return plan;
}

/** The statements that write a grants plan (inserts and raises), each audited like the screen does. */
export function grantsSql(plan, now) {
	const out = [];
	for (const w of plan.inserts) {
		out.push(
			`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name) VALUES (${sqlString(w.subject)}, ${sqlString(w.kind)}, ${sqlString(w.team)}, ${sqlString(w.level)}, 'migrated', ${sqlString(MIGRATOR)}, ${sqlString(now)}, ${sqlString(w.kind === 'email' ? w.name : null)});`,
			auditSql(now, MIGRATOR, 'team.add', {
				subject: whoOf(w),
				kind: w.kind,
				team: w.team,
				level: w.level,
				source: 'migrated'
			})
		);
	}
	for (const r of plan.raises) {
		out.push(
			`UPDATE team_members SET level = ${sqlString(r.level)} WHERE id = ${Number(r.id)} AND revoked_at IS NULL;`,
			auditSql(now, MIGRATOR, 'team.level', { id: r.id, team: r.team, from: r.from, to: r.level })
		);
	}
	return out;
}

/**
 * Every live old grant that does NOT yet have a live team row at its level or higher, as words
 * that carry no address. An empty list is the "verified" that lets the archive run.
 */
export function unverifiedGrants(grants, members) {
	const live = new Map(members.map((m) => [memberKey(m.kind, m.subject, m.team), m]));
	const out = [];
	for (const g of grants) {
		const m = OLD_GRANTS[g.role];
		if (!m) continue;
		const have = live.get(memberKey(g.kind, g.subject, m.team));
		if (!have || rank(have.level) < rank(m.level)) {
			out.push({ id: g.id, role: g.role, who: whoOf(g) });
		}
	}
	return out;
}

/** Archive style: the grant rows stay, marked with who ended them and when. Audited like revokeGrant. */
export function archiveSql(grantIds, now) {
	// The audit row goes first and only for a grant still live, so a re-run over an archived row logs nothing.
	return grantIds.flatMap((id) => [
		`INSERT INTO audit (at, who, action, detail) SELECT ${sqlString(now)}, ${sqlString(MIGRATOR)}, 'role.revoke', ${sqlString(JSON.stringify({ id: Number(id) }))} WHERE EXISTS (SELECT 1 FROM role_grants WHERE id = ${Number(id)} AND revoked_at IS NULL);`,
		`UPDATE role_grants SET revoked_by = ${sqlString(MIGRATOR)}, revoked_at = ${sqlString(now)} WHERE id = ${Number(id)} AND revoked_at IS NULL;`
	]);
}

// ---------- seed ----------

/**
 * Who did something on the social desk or a shoot since `since` (yyyy-MM-dd): name, what, count.
 * One query per kind of action, never a UNION: D1 refuses more than a few terms in a compound SELECT
 * (the local sqlite the tests use does not, so a UNION would pass the tests and fail live).
 * The youth account is left out (students are not the Creative team). A post counts when it was
 * last touched in the window. A claim counts while it stands (unclaiming archives it).
 */
export function actorsQueries(since, { account = 'main' } = {}) {
	const S = sqlString(since);
	const w = `account = ${sqlString(account)} AND updated_at >= ${S}`;
	const posts = [
		`SELECT maker AS name, 'made' AS what, COUNT(*) AS n FROM social_posts WHERE ${w} AND maker IS NOT NULL GROUP BY maker`,
		`SELECT created_by AS name, 'added' AS what, COUNT(*) AS n FROM social_posts WHERE ${w} GROUP BY created_by`,
		`SELECT people_checked_by AS name, 'checked' AS what, COUNT(*) AS n FROM social_posts WHERE ${w} AND people_checked_by IS NOT NULL GROUP BY people_checked_by`,
		`SELECT approved_by AS name, 'checked' AS what, COUNT(*) AS n FROM social_posts WHERE ${w} AND approved_by IS NOT NULL GROUP BY approved_by`,
		`SELECT updated_by AS name, 'moved' AS what, COUNT(*) AS n FROM social_posts WHERE ${w} AND updated_by IS NOT maker AND updated_by IS NOT created_by GROUP BY updated_by`,
		`SELECT posted_by AS name, 'posted' AS what, COUNT(*) AS n FROM social_posts WHERE ${w} AND posted_by IS NOT NULL GROUP BY posted_by`
	];
	const claims = `SELECT person AS name, 'claimed' AS what, COUNT(*) AS n FROM shoot_claims WHERE archived_at IS NULL AND claimed_at >= ${S} GROUP BY person`;
	return [...posts, ...(account === 'main' ? [claims] : [])];
}

export const PEOPLE_QUERY = `SELECT rota, email, status FROM people`;
export const TRAINING_QUERY = `SELECT name, sound, pro, stream, camera, photo, video FROM training`;
export const SERVICES_QUERY = (since) =>
	`SELECT date, trad_stream, trad_sound, trad_pro, trad_camera, cont_sound, cont_pro, photo, video FROM services WHERE date >= ${sqlString(since)}`;
export const SETUP_QUERY = `SELECT value FROM meta WHERE key = 'setup'`;

const SLOT_COLUMNS = {
	tradStream: 'trad_stream',
	tradSound: 'trad_sound',
	tradPro: 'trad_pro',
	tradCamera: 'trad_camera',
	contSound: 'cont_sound',
	contPro: 'cont_pro',
	photo: 'photo',
	video: 'video'
};

/** A services row as the teams rules read it. */
export const serviceOf = (r) => ({
	date: String(r.date),
	slots: Object.fromEntries(Object.entries(SLOT_COLUMNS).map(([k, c]) => [k, r[c] ?? '']))
});

const SAY = {
	made: (n) => `made ${n} post${n === 1 ? '' : 's'}`,
	added: (n) => `added ${n} idea${n === 1 ? '' : 's'}`,
	checked: (n) => `checked ${n} post${n === 1 ? '' : 's'}`,
	moved: (n) => `moved ${n} post${n === 1 ? '' : 's'}`,
	posted: (n) => `posted ${n}`,
	claimed: (n) => `claimed ${n} shoot${n === 1 ? '' : 's'}`
};
const ORDER = Object.keys(SAY);

/** "made 3 posts, claimed 1 shoot". */
export function whyText(counts) {
	return ORDER.filter((k) => counts[k] > 0)
		.map((k) => SAY[k](counts[k]))
		.join(', ');
}

/** Sum rows of {name, what, n} into name -> {what: n}. */
export function tally(rows) {
	const by = new Map();
	for (const r of rows) {
		const key = norm(r.name);
		if (!key) continue;
		const c = by.get(key) ?? {};
		c[r.what] = (c[r.what] ?? 0) + Number(r.n);
		by.set(key, c);
	}
	return by;
}

/**
 * The Creative seed: Roster people who worked on the desk or a shoot in the window and are not
 * already Creative members (derived from the Training tab or the schedule, or a live stored row),
 * not coordinators (they hold the desk through their own role), and not on the youth account.
 * Returns who to add, who was already covered, and names that match nobody on the Roster.
 */
export function planSeed({ actors, people, training, services, members, today, skipNames = [] }) {
	const counts = tally(actors);
	const roster = new Map(people.map((p) => [norm(p.rota), p]));
	const trainingBy = new Map(training.map((t) => [norm(t.name), t]));
	const skip = new Set(skipNames.map(norm));
	const plan = { add: [], covered: [], coordinators: [], unmatched: [] };
	for (const [name, c] of [...counts].sort((a, b) => a[0].localeCompare(b[0]))) {
		const p = roster.get(name);
		if (!p) {
			plan.unmatched.push({ name, why: whyText(c) });
			continue;
		}
		if (skip.has(name)) {
			plan.coordinators.push({ name: p.rota, why: whyText(c) });
			continue;
		}
		const mine = services.filter((s) => ['photo', 'video'].some((k) => norm(s.slots[k]) === name));
		const derived = derivedFrom({
			rota: p.rota,
			stored: [],
			training: trainingBy.get(name) ?? null,
			services: mine,
			today
		}).has('creative');
		const stored = members.some(
			(m) =>
				m.team === 'creative' &&
				((m.kind === 'rota' && norm(m.subject) === name) ||
					(m.kind === 'email' && !!p.email && norm(m.subject) === norm(p.email)))
		);
		const row = { name: p.rota, subject: name, status: p.status, why: whyText(c) };
		if (derived || stored) plan.covered.push(row);
		else plan.add.push(row);
	}
	return plan;
}

export function seedSql(plan, now) {
	return plan.add.flatMap((r) => [
		`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name) VALUES (${sqlString(r.subject)}, 'rota', 'creative', 'member', 'seed', ${sqlString(SEEDER)}, ${sqlString(now)}, NULL);`,
		auditSql(now, SEEDER, 'team.add', {
			subject: r.subject,
			kind: 'rota',
			team: 'creative',
			level: 'member',
			source: 'seed'
		})
	]);
}

/** The list Nathan checks before step 7, as a Markdown table. Written outside the repo only. */
export function seedMarkdown(plan, { today, since }) {
	const lines = [
		`# Creative seed, ${today}`,
		'',
		`Everyone who worked on the social desk or a shoot between ${since} and ${today}, on the Roster, not already Creative and not a coordinator. Each is (or would be) a stored Creative member, source seed.`,
		'',
		'| Name | Why | Roster status |',
		'| --- | --- | --- |',
		...plan.add.map((r) => `| ${r.name} | ${r.why} | ${r.status || 'none'} |`)
	];
	if (!plan.add.length) lines.push('| (nobody) | | |');
	const more = (title, rows) =>
		rows.length ? ['', `## ${title}`, '', ...rows.map((r) => `- ${r.name}: ${r.why}`)] : [];
	return [
		...lines,
		...more('Already Creative (no row needed)', plan.covered),
		...more('Coordinators (hold the desk through their role)', plan.coordinators),
		...more('Names not on the Roster (not seeded)', plan.unmatched),
		''
	].join('\n');
}

// ---------- check ----------

/** The capabilities whose pages leave a trace of who used them, and which trace. */
export const USAGE_OF = {
	'social.read': 'main',
	'social.manage': 'main',
	'shoots.read': 'main',
	'shoots.manage': 'main',
	'social.youth.make': 'youth',
	'social.youth.approve': 'youth'
};

/**
 * Who could open `capability` today and who could under `after` (a full list of roles: the
 * proposed row), over the Roster and everyone with a live grant or team row by email, and who
 * actually used it lately. `usage` is name -> count, or null when that capability leaves no trace.
 * `now` is the row that applies today (the live map by default); a spec passes the row as it stood
 * before a step 7 change, since the live map has already moved.
 */
export function checkReport({
	capability,
	after,
	people,
	grants,
	members,
	training,
	services,
	setupCoordinators,
	adminEmails,
	today,
	usage,
	youthOn = true,
	now
}) {
	const before = now ?? CAPABILITIES[capability];
	if (!before) throw new Error(`Unknown capability: ${capability}`);
	const trainingBy = new Map(training.map((t) => [norm(t.name), t]));
	const mineOf = (rows, p) =>
		rows.filter((r) =>
			r.kind === 'rota'
				? norm(r.subject) === norm(p.rota)
				: !!p.email && norm(r.subject) === norm(p.email)
		);
	const rosterEmails = new Set(people.map((p) => norm(p.email)).filter(Boolean));
	// Off the Roster: one person per address that has a live grant or team row.
	const offRoster = new Map();
	for (const r of [...grants, ...members])
		if (r.kind === 'email' && !rosterEmails.has(norm(r.subject)))
			offRoster.set(norm(r.subject), r.name || offRoster.get(norm(r.subject)) || null);
	const candidates = [
		...people.map((p) => ({ person: p, email: p.email, display: p.rota })),
		...[...offRoster].map(([email, name]) => ({
			person: null,
			email,
			display: name || 'someone off the rota'
		}))
	];
	const rows = [];
	for (const c of candidates) {
		const pRef = c.person ?? { rota: '', email: c.email };
		const mineGrants = mineOf(grants, pRef);
		const mineMembers = mineOf(members, pRef);
		const mySlots = c.person
			? services.filter((s) => Object.values(s.slots).some((v) => norm(v) === norm(c.person.rota)))
			: [];
		const a = accessFor({
			email: c.email,
			person: c.person,
			coordinatorsText: setupCoordinators,
			adminEmailsText: adminEmails,
			grants: mineGrants.map((g) => g.role),
			grantName: c.person ? null : c.display,
			teamRows: mineMembers.map((m) => ({ team: m.team, level: m.level })),
			teamTraining: c.person ? (trainingBy.get(norm(c.person.rota)) ?? null) : null,
			teamServices: mySlots,
			today,
			youthOn
		});
		if (!a) continue;
		rows.push({
			name: c.display,
			roles: a.roles,
			before: a.roles.some((r) => before.includes(r)),
			after: a.roles.some((r) => after.includes(r)),
			used: usage ? (usage.get(norm(c.person ? c.person.rota : c.display)) ?? 0) : null
		});
	}
	const named = (f) =>
		rows
			.filter(f)
			.map((r) => r.name)
			.sort();
	const lost = rows.filter((r) => r.before && !r.after);
	return {
		capability,
		before: named((r) => r.before),
		after: named((r) => r.after),
		gained: named((r) => !r.before && r.after),
		lost: lost.map((r) => r.name).sort(),
		usedAndLost: lost
			.filter((r) => (r.used ?? 0) > 0)
			.map((r) => ({ name: r.name, uses: r.used }))
			.sort((a, b) => a.name.localeCompare(b.name)),
		traced: usage !== null
	};
}

export { parseCoordinators, derivedSince };

/** Today on the church's clock, yyyy-MM-dd (the same as server/db.ts todayIso). */
export function todayChurch(now = new Date()) {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'America/New_York',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(now);
}
