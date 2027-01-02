// What the signed-in frame's navigation needs from the server: the team focus, the team workspace
// switch, the Team area's folded groups and chat's unread count. Shared
// by the team layout and the leaders' layout, since a leader page that runs a team is drawn in the
// team's own frame with its Lead group (lead-nav.ts). Each part never throws.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { can } from '#lib/capabilities.js';
import { getHubSettings, teamFocusOnFor, youthAccountOn } from '#lib/server/hub-settings.js';
import { bandOn } from '#lib/server/band-rota.js';
import { hasWorshipChoice } from '#lib/lead-nav.js';
import { getShowEverything } from '#lib/server/nav-prefs.js';
import { getNavGroups } from '#lib/server/nav-groups.js';
import { getNavTeam } from '#lib/server/nav-team.js';
import { teamInputsFor } from '#lib/server/team-members.js';
import { creativeHasSundays, showEverythingFor, workspaceTeams } from '#lib/team-focus.js';
import { personKey } from '#lib/server/person-key.js';
import { chatOpenFor, chatCounts, viewerOf } from '#lib/server/chat.js';
import { streamedLater } from '#lib/server/stream.js';
import { whoLeads } from '#lib/server/who-leads.js';

/**
 * The inputs the frame's focus needs: is it on, this person's "Show everything" (stored choice,
 * else the role default) and, for Creative members, whether they have Sundays. Never throws.
 */
export async function loadFocus(
	locals: App.Locals,
	rota: string | null | undefined
): Promise<{ on: boolean; showEverything: boolean; creativeSundays: boolean } | null> {
	const [on, stored] = await Promise.all([
		teamFocusOnFor(env.DB),
		getShowEverything(env.DB, personKey(locals)).catch(() => null)
	]);
	if (!on) return null;
	try {
		const showEverything = showEverythingFor(locals.roles, stored);
		let creativeSundays = false;
		if (!showEverything && rota && locals.roles.includes('creative:member')) {
			const today = todayIso();
			const inputs = await teamInputsFor(env.DB, { rota, email: locals.user?.email ?? '' }, today);
			creativeSundays = creativeHasSundays({ rota, today, ...inputs });
		}
		return { on: true, showEverything, creativeSundays };
	} catch {
		return null;
	}
}

/**
 * Team workspaces (team-focus.ts): for someone who can switch between AV Team and Creative, the
 * stored choice and whether the Creative workspace has their Sundays. Read for nobody else.
 * Never throws.
 */
export async function loadTeamSwitch(
	locals: App.Locals,
	rota: string | null | undefined
): Promise<{ navTeam: string | null; creativeSundays: boolean | undefined }> {
	// Someone with Sundays and Worship reads it too: it may hold `worship` (lead-nav.ts).
	if (workspaceTeams(locals.roles).length < 2 && !hasWorshipChoice(locals.roles))
		return { navTeam: null, creativeSundays: undefined };
	try {
		const today = todayIso();
		const [navTeam, creativeSundays] = await Promise.all([
			getNavTeam(env.DB, personKey(locals)),
			rota && locals.roles.includes('creative:member') && workspaceTeams(locals.roles).length > 1
				? teamInputsFor(env.DB, { rota, email: locals.user?.email ?? '' }, today).then((inputs) =>
						creativeHasSundays({ rota, today, ...inputs })
					)
				: false
		]);
		// One team (and Worship): only the choice matters, the Creative test is for switchers.
		return {
			navTeam,
			creativeSundays: workspaceTeams(locals.roles).length < 2 ? undefined : creativeSundays
		};
	} catch {
		return { navTeam: null, creativeSundays: false };
	}
}

/**
 * Which switched parts this person has: chat, the youth account and the band rota. The frame and
 * the pages that list destinations (Tools and settings) ask here, so they can never disagree.
 */
export async function frameSwitches(
	locals: App.Locals
): Promise<{ chatOn: boolean; youthOn: boolean; bandOn: boolean }> {
	const [chatOn, youthOn, band] = await Promise.all([
		can(locals.roles, 'chat.read')
			? chatOpenFor(env.DB, viewerOf(locals)).catch(() => false)
			: false,
		youthAccountOn(env.DB),
		// The Worship frame's Band item (the band desk draws in that frame: lead-nav.ts).
		can(locals.roles, 'band.read')
			? getHubSettings(env.DB)
					.then((s) => bandOn(s))
					.catch(() => false)
			: false
	]);
	return { chatOn, youthOn, bandOn: band };
}

/**
 * Everything the frame's navigation reads. What decides which items exist (focus, the team switch,
 * folded groups, whether chat is open, the Band item) is awaited, read together; the counts
 * stream (`streamedLater`) and the frame draws them in place when they arrive
 * (docs/PERFORMANCE.md "The frame load, 2026-12-10").
 */
export async function loadFrameNav(locals: App.Locals, rota: string | null | undefined) {
	const viewer = viewerOf(locals);
	// One read of the room list serves both counts.
	let once: ReturnType<typeof chatCounts> | null = null;
	const counts = () => (once ??= chatCounts(env.DB, viewer));
	const [focus, { chatOn, youthOn, bandOn: band }, navGroups, teamSwitch, leaders] =
		await Promise.all([
			loadFocus(locals, rota),
			frameSwitches(locals),
			getNavGroups(env.DB, personKey(locals)),
			loadTeamSwitch(locals, rota),
			whoLeads(env.DB, viewer, env.ADMIN_EMAILS)
		]);
	return {
		/** Who leads each team, for the "Who can" line on any page (docs/DESIGN.md "Who can"). */
		whoLeads: leaders,
		focus,
		youthOn,
		chatOn,
		/** Streamed: unread chat messages (0 while chat is closed to this person). */
		chatUnread: chatOn ? streamedLater(() => counts().then((c) => c?.unread ?? 0), 0) : 0,
		/** Streamed: unread messages that name this person (the tab's favicon mark). */
		chatMentions: chatOn ? streamedLater(() => counts().then((c) => c?.mentions ?? 0), 0) : 0,
		bandOn: band,
		navGroups,
		...teamSwitch
	};
}
