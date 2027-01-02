// Sign-ups in a leader's words (docs/DESIGN.md "Sign-ups list"): who is waiting and since when, what
// each stage is called, and the note "Reply" starts in the leader's own mail. Nothing here sends
// anything: the link opens their mail or messages, and they press Send there.
import { can, mayLead, type AnyRole } from '#lib/capabilities.js';
import { contactHref } from '#lib/contact-link.js';
import { leadNames, namesInWords, teamInWords, type WhoLeads } from '#lib/who-can.js';
import type { EnquiryStage } from '#lib/server/enquiries.js';

/** Whose sign-up it is: `worship` is the band and the choir. */
export type SignupTeam = 'av' | 'creative' | 'worship';
export const SIGNUP_TEAMS: readonly SignupTeam[] = ['av', 'creative', 'worship'];
export const SIGNUP_TEAM_WORDS: Record<SignupTeam, string> = {
	av: 'AV',
	creative: 'Creative',
	worship: 'Band and choir'
};

/**
 * May answer this sign-up and say where they are: whoever leads a team it is for. A pastor reads every
 * team's, on a team of their own or not, and answers none they do not lead.
 */
export const mayAnswer = (roles: readonly AnyRole[], teams: readonly SignupTeam[]): boolean =>
	teams.some((t) => (t === 'worship' ? can(roles, 'band.enquiries') : mayLead(roles, t)));

/** The first word of a name, for a button or a sentence. */
export const firstWord = (name: string): string => name.trim().split(/\s+/)[0] || 'them';

/** Where somebody can get to: its name, the menu's words for it, and what the page says once saved. */
export const MOVES: readonly {
	to: EnquiryStage;
	label: string;
	press: string;
	said: (who: string) => string;
}[] = [
	{
		to: 'contacted',
		label: 'Answered',
		press: 'They have an answer',
		said: (who) => `${who} has an answer.`
	},
	{
		to: 'tried',
		label: 'Tried a Sunday',
		press: 'They tried a Sunday',
		said: (who) => `${who} tried a Sunday.`
	},
	{ to: 'joined', label: 'Joined', press: 'They joined', said: (who) => `${who} joined.` },
	{
		to: 'closed',
		label: 'Not going ahead',
		press: 'Not going ahead',
		said: (who) => `${who} is not going ahead.`
	},
	{
		to: 'new',
		label: 'Waiting for an answer',
		press: 'Put back to waiting',
		said: (who) => `${who} is waiting for an answer again.`
	}
];
export const stageWords = (s: EnquiryStage): string => MOVES.find((m) => m.to === s)?.label ?? s;

/** What a reply is about: the sign-up's own words. */
export interface ReplyAbout {
	name: string;
	contact: string;
	/** "Camera and Sound"; '' when they were not sure yet. */
	jobs: string;
	/** "Sunday, January 10" when they picked one to come and watch. */
	sunday?: string;
	question?: string | null;
}

/** The note a reply starts with. The gap before the name is where the leader writes the answer. */
export function replyWords(to: ReplyAbout, me: { name: string; team: string }): string {
	const from = me.name ? `This is ${me.name} from the ${teamInWords(me.team)} at Crestview. ` : '';
	return [
		`Hi ${firstWord(to.name)},`,
		`${from}Thank you for signing up${to.jobs ? ` for ${to.jobs}` : ''}.`,
		...(to.sunday ? [`You asked to come on ${to.sunday}.`] : []),
		...(to.question?.trim() ? [`You asked: "${to.question.trim()}"`] : []),
		'',
		me.name
	]
		.join('\n\n')
		.trimEnd();
}

/**
 * A link that opens the leader's own mail (or messages, for a phone number) with that note in it.
 * Null when the contact is neither. Only the bare address or the digits go before the `?`, so
 * nothing a visitor typed can add a recipient.
 */
export function replyLink(
	to: ReplyAbout,
	me: { name: string; team: string }
): { by: 'email' | 'text'; href: string } | null {
	const link = contactHref(to.contact);
	if (!link) return null;
	const body = encodeURIComponent(replyWords(to, me).replace(/\n/g, '\r\n'));
	return link.startsWith('mailto:')
		? { by: 'email', href: `${link}?subject=${encodeURIComponent(REPLY_SUBJECT)}&body=${body}` }
		: // `?&body=` is the one form both kinds of phone read.
			{ by: 'text', href: `sms:${link.slice('tel:'.length)}?&body=${body}` };
}
export const REPLY_SUBJECT = 'Your sign-up at Crestview';

/** What a row and its panel offer one reader for one sign-up. */
export interface SignupWay {
	/** The link that opens their own mail or messages; null when the contact is neither. */
	reply: ReturnType<typeof replyLink>;
	/** The same note, to copy where no mail app opens. */
	note: string;
	/** The add form filled in from this sign-up; null for who may not add, and for the band. */
	add: string | null;
	/** Whose sign-up it is ("AV and Creative"), where the list holds more than one team's. */
	whose: string;
}

/** Where "Add to the team" goes, with the form filled in from the sign-up; null for who may not. */
export function addHref(
	s: { id: string; teams: readonly SignupTeam[] },
	roles: readonly AnyRole[]
): string | null {
	const from = `from=${encodeURIComponent(s.id)}`;
	// The AV form also puts somebody on the Creative schedule, so whoever has it uses it for both.
	if (!s.teams.some((t) => t !== 'worship')) return null;
	if (can(roles, 'roster.edit')) return `/my/team/people?team=av&${from}`;
	return s.teams.includes('creative') && mayLead(roles, 'creative')
		? `/my/team/people?team=creative&${from}`
		: null;
}

/**
 * Sign-ups waiting on another team's list, for a leader who cannot open it: how many, and who has
 * them. "1 for Worship is with Jordan." No name of whoever signed up is ever in it.
 */
export function elsewhereWords(
	others: readonly { team: SignupTeam; waiting: number }[],
	who: WhoLeads | null | undefined
): string {
	return others
		.filter((o) => o.waiting > 0)
		.map(({ team, waiting }) => {
			const label = team === 'worship' ? 'Worship' : SIGNUP_TEAM_WORDS[team];
			const names = namesInWords(leadNames(team, 'signUps', who));
			const own = !!who?.names[team]?.length;
			const has = waiting === 1 ? 'is' : 'are';
			if (!names) return `${waiting} for ${label} ${has} with that team's leaders.`;
			return own
				? `${waiting} for ${label} ${has} with ${names}.`
				: `${waiting} for ${label} ${has} with ${names}: that team has no leader yet.`;
		})
		.join(' ');
}
