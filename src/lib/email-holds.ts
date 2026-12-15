// Leader email holds (docs/REFERENCE.md "Leader email holds"). Pure: which kinds of automatic email
// a leader may turn off for someone on a team they lead. A hold wins over the person's own choice
// (email-settings.ts) until a leader lifts it. Sign-in emails and other emails with no setting are
// never held: a person must always be able to sign in.
import { EMAIL_SETTINGS, isEmailSetting, type EmailSetting } from './email-settings.js';
import { featuresOf } from './team-features.js';
import { isBuiltInTeam, type TeamId } from './teams.js';

/** Every email the person could turn off, now and any added later. */
export const HOLD_ALL = 'all';
export type HoldKind = EmailSetting | typeof HOLD_ALL;

export const isHoldKind = (v: unknown): v is HoldKind => v === HOLD_ALL || isEmailSetting(v);

/** The emails each team's people get. A lead sees the kinds of the teams they lead. */
export const TEAM_EMAILS: Record<TeamId, readonly EmailSetting[]> = {
	av: [
		'sunday',
		'rota',
		'week',
		'news',
		'order',
		'academy',
		'meetings',
		'gear',
		'events',
		'digest'
	],
	creative: ['shoots', 'week', 'news', 'academy', 'events', 'digest'],
	youth: ['news', 'events', 'digest'],
	worship: ['band', 'choir', 'order', 'news', 'academy', 'events', 'digest']
};

/**
 * The same for any team. One added in the hub gets what its features bring: news, learning, events
 * and the Monday summary (the Creative list without the rota), and shoots while it has Shoots.
 */
export function teamEmailsOf(team: TeamId): readonly EmailSetting[] {
	if (isBuiltInTeam(team)) return TEAM_EMAILS[team];
	const f = featuresOf(team);
	return [
		...(f.includes('shoots') ? (['shoots'] as const) : []),
		...(f.includes('base') ? (['news', 'academy', 'events', 'digest'] as const) : [])
	];
}

/** The kinds to list, in the settings' own order: an admin sees every one. */
export function holdKindsFor(teams: readonly TeamId[], admin: boolean): EmailSetting[] {
	const all = Object.keys(EMAIL_SETTINGS) as EmailSetting[];
	if (admin) return all;
	const mine = new Set(teams.flatMap((t) => teamEmailsOf(t)));
	return all.filter((k) => mine.has(k));
}

/** A row's state for its badge: every email off, some off, or none held. */
export function holdState(held: readonly string[]): 'all' | 'some' | '' {
	if (held.includes(HOLD_ALL)) return 'all';
	return held.length ? 'some' : '';
}

export const HOLD_WORDS = {
	all: 'No emails',
	some: 'Some emails off'
} as const;
