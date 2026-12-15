// The top rail of the signed-in areas (docs/DESIGN.md "Top rail"): the corner icons and, only
// when it matters, a status; never a second menu. Everything it needs to decide lives here as pure functions so the words
// and the per-role rules have tests. The server fills `RailData` once per layout load
// (`#lib/server/rail.ts`).
import { serviceName } from './catalog.js';
import { sundayShelved } from '#lib/sunday-shelf.js';
import { can, type AnyRole } from './capabilities.js';
import { inAdmin } from './admin-nav.js';
import { frameSpace, type HomeSpace } from './lead-nav.js';
import { inWorship } from './team.js';
import type { NoticeItem } from './notices.js';

/** The signed-in person's next Sunday with a job, cut down to what the frame needs. */
export interface RailSunday {
	/** The service row id (links and the "I can't make it" flow use it). */
	id: string;
	/** YYYY-MM-DD */
	date: string;
	/** The first job's role: "Sound". */
	role: string;
	/** Further jobs the same Sunday: 0 or more. */
	more: number;
	/** The first job's time ("9:30", the Sheet's 12-hour clock), null on a special service. */
	time: string | null;
	/** "I'll be there", and they still hold the jobs they said it for (isConfirmed). */
	confirmed: boolean;
	/** A newcomer's planned first Sunday: they are watching the job, there is nothing to confirm. */
	shadow?: boolean;
	/** Today only: they have tapped "I'm here". */
	here?: boolean;
}

/** A live run right now (live-run.ts), cut down for the rail: the run, not the schedule. */
export interface RailLive {
	service: string;
	/** 1-based item the run is on. */
	item: number;
	count: number;
}

/** What the service clock says while a run is live: it follows the run's own item. */
export function liveRailWords(l: RailLive): { word: string; readout: string; aria: string } {
	return {
		word: 'Live',
		readout: `${l.item} of ${l.count}`,
		aria: `${serviceName(l.service)} is live, item ${l.item} of ${l.count}`
	};
}

/** Pages that follow the live run over the socket themselves (SundayBridge, the worship order). */
const LIVE_BRIDGED = /^\/(my\/schedule\/[^/]+\/live|worship-team\/order)(\/|$)/;

/** How often the rail re-reads the run on pages that have no socket of their own. */
export const LIVE_POLL_MS = 20_000;

/**
 * Whether the rail should keep asking the server about the live run: on a service day while the
 * clock is anywhere in its window (a run can start early), and while a run is on (it can end),
 * except on the pages that already hear the caller over the socket. Without this a follower on
 * another page keeps the schedule's "Live in 3:26" after the run has started.
 */
export function shouldPollLive(
	phase: 'off' | 'wait' | 'setup' | 'live' | 'pack' | 'done',
	live: RailLive | null,
	pathname: string
): boolean {
	if (LIVE_BRIDGED.test(pathname)) return false;
	// Shelved (sunday-shelf.ts): no run can start, so the clock keeps to the schedule and never asks.
	if (sundayShelved('live-run') && !live) return false;
	return !!live || (phase !== 'off' && phase !== 'done');
}

export interface RailData {
	/** Someone with Sundays (team.enter): the chip, the bell and the quick action may show. */
	hasSundays: boolean;
	/** Their next Sunday, or null for "No Sundays coming up". */
	sunday: RailSunday | null;
	/** The bell's number: needs an answer plus unread heads-ups (badgeFor). */
	forYou: number;
	/** What the bell opens with: needs an answer first, then unread. */
	notices?: NoticeItem[];
	/** Lines in the coordinators' "Needs you" queue; null unless rota.read. */
	needs: number | null;
	/** The live run, when one is on (the clock then follows it); undefined or null otherwise. */
	live?: RailLive | null;
}

export type RailWorkspace = 'team' | 'worship' | 'admin';

/** The workspace a path belongs to, the same rule the sidebar and phone bar use. */
export function railWorkspace(
	roles: readonly AnyRole[] | null | undefined,
	pathname: string,
	/** The workspace the person is in, for a page both reach (frame-space.svelte.ts preferFor). */
	prefer?: HomeSpace | null
): RailWorkspace {
	if (inAdmin(pathname)) return 'admin';
	if (inWorship(pathname)) return 'worship';
	return frameSpace(roles, pathname, prefer) === 'worship' ? 'worship' : 'team';
}

export interface RailPlan {
	/** The "For you" bell. */
	bell: boolean;
	/** "I can't make it" for the next Sunday (a row in the phone's More sheet). */
	quick: 'cant' | null;
	/** The offline notice (coordinators). */
	sync: boolean;
	/** Where the Live lamp goes while a service is on, null = no lamp. */
	lampHref: string | null;
}

/**
 * What the frame shows this person here. One place for the per-role rules:
 * - team workspace: bell, "I can't make it" (only with a Sunday to miss), lamp;
 * - coordinators: bell, the offline notice, lamp;
 * - worship workspace and church-staff guests: no quick action.
 */
export function railPlan(
	roles: readonly AnyRole[] | null | undefined,
	workspace: RailWorkspace,
	data: Pick<RailData, 'sunday' | 'needs'>
): RailPlan {
	const sundays = can(roles, 'team.enter');
	const coordinator = workspace === 'admin' && can(roles, 'rota.read');
	return {
		bell: can(roles, 'notices.read'),
		quick: workspace === 'team' && sundays && data.sunday ? 'cant' : null,
		sync: coordinator,
		lampHref: sundays
			? '/my/schedule/next'
			: can(roles, 'worship.enter')
				? '/worship-team'
				: can(roles, 'rota.read')
					? '/admin'
					: null
	};
}

export interface SwitchOption {
	href: string;
	label: string;
	icon: 'calendar' | 'mic' | 'music' | 'jobs';
}

/**
 * The other workspaces this person can open, for the profile menu ("Switch to ..."). The same
 * rule as the phone "More" sheet. The editors' workspace opens at its first page (`adminHref`):
 * a worship leader has no rota overview.
 */
export function switchOptions(
	roles: readonly AnyRole[] | null | undefined,
	workspace: RailWorkspace,
	adminHref: string | null
): SwitchOption[] {
	const team = can(roles, 'team.enter');
	const worship = can(roles, 'worship.enter');
	const admin = can(roles, 'admin.enter');
	return [
		...(team && workspace !== 'team'
			? [{ href: '/my', label: 'Switch to My Sundays', icon: 'calendar' as const }]
			: []),
		...(worship && workspace !== 'worship'
			? [{ href: '/worship-team', label: 'Switch to Worship', icon: 'music' as const }]
			: []),
		// Leaders with a team or worship home lead from inside it (Lead and Hub settings in their
		// sidebar, lead-nav.ts), so the leader pages are never a workspace to switch to for them.
		...(admin && !team && !worship && workspace !== 'admin'
			? [
					{
						href: adminHref ?? '/admin',
						label: can(roles, 'rota.read') ? 'Switch to Leaders' : 'Switch to editing',
						icon: 'jobs' as const
					}
				]
			: [])
	];
}

/** The "I can't make it" flow for one Sunday (a form page: nothing happens until they send it). */
export const cantHref = (id: string) => `/my/cant-make-it?id=${encodeURIComponent(id)}`;

/** The bell's name: a count for screen readers, and the plain words when there is none. */
export function bellLabel(count: number): string {
	return count > 0 ? `For you, ${count} new` : 'For you';
}

/** The "Needs you" button's name. */
export function needsLabel(count: number): string {
	return count > 0 ? `Needs you, ${count} waiting` : 'Needs you, nothing waiting';
}

/** A count for the small badge: 99+ keeps the badge from growing. */
export const badgeCount = (n: number) => (n > 99 ? '99+' : String(n));
