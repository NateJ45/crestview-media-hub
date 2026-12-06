// Team news: every published item meant for you, pinned first then newest. Opening this page
// clears the "New" marker on My Sundays (news_seen); the items that were new still say so on
// this visit. Only your own row, always locals.rota.
import { env } from 'cloudflare:workers';
import { parseWiki } from '#lib/editor/index.js';
import { can } from '#lib/capabilities.js';
import { audienceTeam } from '#lib/announcements.js';
import { markSeen, newsFor, readerFor } from '#lib/server/announcements.js';
import { workspaceFor } from '#lib/server/nav-team.js';
import { personKey } from '#lib/server/person-key.js';
import { WORKSPACE_LABELS } from '#lib/team-focus.js';
import { todayIso } from '#lib/server/db.js';
import { requireRole } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireRole(locals, 'volunteer', url);
	const today = todayIso();
	const [found, team] = await Promise.all([
		readerFor(env.DB, rota, locals.roles, today).then((reader) =>
			newsFor(env.DB, reader, rota, today)
		),
		// Two team workspaces (AV Team, Creative): the other team's items sit under their own
		// heading, after this team's and everyone's. Nothing is hidden, so "seen" still means seen.
		workspaceFor(env.DB, { roles: locals.roles, person: personKey(locals) }, url.pathname)
	]);
	await markSeen(env.DB, rota);
	const mine = (n: { audience: Parameters<typeof audienceTeam>[0] }) =>
		!team || !audienceTeam(n.audience) || audienceTeam(n.audience) === team;
	const shape = (list: typeof found) =>
		list.map((n) => ({
			slug: n.slug,
			title: n.title,
			doc: parseWiki(n.body),
			audience: n.audience,
			pinned: n.pinned,
			publishedAt: n.publishedAt,
			by: n.by,
			unread: n.unread
		}));
	return {
		canEdit: can(locals.roles, 'news.edit'),
		items: shape(found.filter(mine)),
		/** The other team workspace's items and its name; empty for people with one workspace. */
		others: shape(found.filter((n) => !mine(n))),
		teamLabel: team ? WORKSPACE_LABELS[team] : null,
		otherLabel: team ? WORKSPACE_LABELS[team === 'av' ? 'creative' : 'av'] : null
	};
};
