// The Team page (docs/REFERENCE.md "Team page"): a person's teams as plain rows that each say where
// they stand, news beside them, and for a leader "Leading this team". The tab (?team=) is read in
// the page, never here (CLAUDE.md "A view of one page never goes to the server"), so the load
// returns every tab's rows at once. One load: the independent counts start together, each one
// query, and nothing is read per row. Only what the person may open is in the data: a row, a count
// or a leader section they could not use is never read or sent. No write path of its own.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can, mayLead, type AnyRole } from '#lib/capabilities.js';
import { buildTeamPage, NO_COUNTS, teamTabs, type TeamCounts } from '#lib/team-page.js';
import { listEnquiries, enquiryIsBand, enquiryTeams } from '#lib/server/enquiries.js';
import { newsFor, readerFor } from '#lib/server/announcements.js';
import { todayIso } from '#lib/server/db.js';
import { getNavTeam } from '#lib/server/nav-team.js';
import { personKey } from '#lib/server/person-key.js';
import { latestChatLine } from '#lib/server/chat-line.js';
import { viewerOf } from '#lib/server/chat.js';
import type { PageServerLoad } from './$types';

const one = async (db: D1Database, sql: string, ...binds: unknown[]): Promise<number> => {
	try {
		const r = await db
			.prepare(sql)
			.bind(...binds)
			.first<{ n: number }>();
		return r?.n ?? 0;
	} catch {
		return 0; // a count that cannot be read is a calm "nothing", never a broken page
	}
};

/** New enquiries per team, split as the boards split them (one read, only for people who lead). */
async function enquiryCounts(db: D1Database): Promise<TeamCounts['enquiries']> {
	const out = { av: 0, creative: 0, worship: 0 };
	try {
		for (const e of await listEnquiries(db, { status: 'new', limit: 200 })) {
			for (const t of enquiryTeams(e)) out[t] += 1;
			if (enquiryIsBand(e)) out.worship += 1;
		}
	} catch {
		/* a calm zero */
	}
	return out;
}

export const load: PageServerLoad = async ({ locals, url, parent }) => {
	// The directory used to live here: an old person link (?who=) goes to its new address.
	const who = url.searchParams.get('who');
	if (who !== null) redirect(307, `/my/team/people?who=${encodeURIComponent(who)}`);

	const roles = locals.roles as readonly AnyRole[];
	const person = personKey(locals);
	const today = todayIso();
	const db = env.DB;
	const tabs = teamTabs(roles);
	const leads = tabs.some((t) => mayLead(roles, t)) || mayLead(roles, 'av');

	const [
		layout,
		news,
		people,
		faults,
		todos,
		shoots,
		learning,
		enquiries,
		stored,
		requests,
		socialReady
	] = await Promise.all([
		parent(),
		can(roles, 'news.read')
			? readerFor(db, person, roles, today).then((r) => newsFor(db, r, person, today))
			: [],
		can(roles, 'team.directory')
			? one(db, `SELECT COUNT(*) AS n FROM people WHERE status = 'On rota'`)
			: 0,
		can(roles, 'gear.read')
			? one(db, `SELECT COUNT(*) AS n FROM faults WHERE state != 'fixed' AND archived_at IS NULL`)
			: 0,
		can(roles, 'todos.read') ? one(db, `SELECT COUNT(*) AS n FROM todos WHERE status = 'open'`) : 0,
		can(roles, 'shoots.read')
			? one(db, `SELECT COUNT(*) AS n FROM shoots WHERE status = 'open' AND date >= ?`, today)
			: 0,
		leads && can(roles, 'training.edit')
			? one(
					db,
					`SELECT COUNT(*) AS n FROM training WHERE 'Training' IN (camera, sound, pro, stream)`
				)
			: 0,
		leads && can(roles, 'enquiries.read') ? enquiryCounts(db) : NO_COUNTS.enquiries,
		tabs.length > 1 ? getNavTeam(db, person) : null,
		// A leader reads the new requests waiting on the team; anyone else their own still open.
		can(roles, 'requests.manage')
			? one(
					db,
					`SELECT COUNT(*) AS n FROM media_requests WHERE stage = 'new' AND archived_at IS NULL`
				)
			: can(roles, 'requests.send')
				? one(
						db,
						`SELECT COUNT(*) AS n FROM media_requests
							 WHERE requester_key = ? AND stage IN ('new', 'accepted', 'doing') AND archived_at IS NULL`,
						person
					)
				: 0,
		can(roles, 'social.read')
			? one(
					db,
					`SELECT COUNT(*) AS n FROM social_posts
						 WHERE state = 'ready' AND account = 'main' AND archived_at IS NULL`
				)
			: 0
	]);
	// The newest chat line, after the layout says chat is open to this person (never read for others).
	const chatOn = !!(layout as { chatOn?: boolean }).chatOn;
	const chatLine =
		chatOn && can(roles, 'chat.read') ? await latestChatLine(db, viewerOf(locals)) : null;

	const counts: TeamCounts = {
		newsUnread: news.filter((n) => n.unread).length,
		people,
		faults,
		todos,
		shoots,
		learning,
		enquiries,
		requests,
		socialReady
	};
	const flags = {
		chatOn: !!(layout as { chatOn?: boolean }).chatOn,
		youthOn: !!(layout as { youthOn?: boolean }).youthOn,
		bandOn: !!(layout as { bandOn?: boolean }).bandOn
	};
	const page = buildTeamPage({
		roles,
		flags,
		counts,
		chatLine,
		news: news.map((n) => ({
			slug: n.slug,
			title: n.title,
			by: n.by,
			publishedAt: n.publishedAt,
			unread: n.unread,
			audience: n.audience
		}))
	});
	// Which tab opens first: the team the person last stood in, else the first they have.
	const first = page.tabs.find((t) => t.id === stored)?.id ?? page.views[0]?.team;
	return { ...page, first };
};
