// "Only the AV team's leader can change who is on: Morgan." (docs/DESIGN.md "Who can"): the one
// sentence for a screen that shows something its reader may not change, and the first words of a
// note to whoever can. Who can is read from the capability map, so the sentence and the check
// behind the button can never say two things. Drawn by ui/WhoCan.svelte and the frame's note sheet.
import { can, mayLead, type AnyRole, type Capability } from '#lib/capabilities.js';
import { TEAM_LABELS } from '#lib/teams.js';

interface Thing {
	/** `lead`: the leaders of the team it is about. Else whoever the map gives this capability to. */
	by: 'lead' | Capability;
	/** Follows "can". */
	does: string;
	/** First words for the note. They only fill the field. */
	starts: readonly string[];
}

/** What a screen may say its reader cannot change. Add the thing here, never a sentence in a page. */
export const WHO_CAN = {
	on: {
		by: 'lead',
		does: 'change who is on',
		starts: ['I can do this one.', 'I know somebody who could.', 'This needs a change:']
	},
	people: {
		by: 'lead',
		does: 'add people or change their jobs',
		starts: ['Please add somebody to the team:', "Somebody's jobs need changing:"]
	},
	myJobs: {
		by: 'lead',
		does: 'change your jobs',
		starts: ['I would like to learn another job:', 'My jobs are not right:']
	},
	tryJob: {
		by: 'lead',
		does: 'put you on a new job',
		starts: ['I would like to try this.', 'Could I stand beside somebody first?']
	},
	jobs: {
		by: 'lead',
		does: "change the team's jobs",
		starts: ['Please add a job:', 'A job needs a new name:']
	},
	signOff: {
		by: 'lead',
		does: 'sign this off',
		starts: ['I have done this. Can you sign it off?']
	},
	signUps: {
		by: 'lead',
		does: 'answer these sign-ups',
		starts: ['Somebody new is waiting for an answer:']
	},
	service: {
		by: 'services.edit',
		does: 'add or change a service',
		starts: ['Please add a service:', 'A time or a place is wrong:']
	},
	order: {
		by: 'order.edit',
		does: 'change the order',
		starts: ['Please add this to the order:', 'Something in the order is wrong:']
	},
	guide: {
		by: 'guides.edit',
		does: 'change a guide',
		starts: ['This needs putting right:', 'Something is missing:']
	},
	worshipGuide: {
		by: 'worship.guides',
		does: 'change a worship guide',
		starts: ['This needs putting right:', 'Something is missing:']
	},
	lesson: {
		by: 'guides.edit',
		does: 'change a lesson',
		starts: ['This needs putting right:', 'Something is missing:']
	},
	leads: {
		by: 'roles.manage',
		does: 'choose who leads a team',
		starts: ['Please make somebody a leader:']
	}
} as const satisfies Record<string, Thing>;
export type WhoCanWhat = keyof typeof WHO_CAN;

/**
 * What the frame tells every signed-in page about leaders (`page.data.whoLeads`,
 * server/who-leads.ts): only the names this reader may see, and how they may write to them.
 */
export interface WhoLeads {
	/** First names of each team's leaders; under `admin`, the hub's own. */
	names: Readonly<Record<string, readonly string[]>>;
	/**
	 * `ask`: their own "Ask the leaders" conversation, which every leader reads together. `direct`:
	 * a message to the leaders themselves, for somebody who leads a team and so has no such
	 * conversation. null: chat is not open to them, and nothing offers to write.
	 */
	write: 'ask' | 'direct' | null;
	/** With `direct`: the teams (and `admin`) with a leader who can be written to in Chat. */
	direct: readonly string[];
}

/** The teams whose leaders and editors hold a capability (`by`), the admins left unsaid. */
const LEAD_ROLE: Readonly<Record<string, AnyRole>> = {
	av: 'coordinator',
	creative: 'creative:lead',
	worship: 'worship:lead'
};
const LEAD_TEAMS = Object.keys(LEAD_ROLE);
const holders = (what: WhoCanWhat, team: string): { teams: string[]; editors: boolean } => {
	const { by } = WHO_CAN[what];
	if (by === 'lead') return { teams: [team], editors: false };
	return {
		teams: LEAD_TEAMS.filter((t) => can([LEAD_ROLE[t]], by)),
		editors: can(['editor'], by)
	};
};

/** May this reader do it themselves? Then nothing needs saying. */
export function mayDo(
	roles: readonly AnyRole[] | null | undefined,
	what: WhoCanWhat,
	team: string
): boolean {
	const { by } = WHO_CAN[what];
	return by === 'lead' ? mayLead(roles, team) : can(roles, by);
}

/** "Morgan", "Morgan and Jo", "Morgan, Jo and Sam" */
export const namesInWords = (names: readonly string[]): string =>
	names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** "AV team". A team made in the hub may already carry the word ("Care Team"). */
export function teamInWords(team: string): string {
	const label = TEAM_LABELS[team] ?? team;
	return /\bteam$/i.test(label) ? label : `${label} team`;
}

/**
 * Whose names to say and who a note goes to: this team's leaders, else a team's that can. Where it has
 * no leader to name, the hub's admins, who can too (told only to somebody who leads a team).
 */
function whom(team: string, what: WhoCanWhat, who: WhoLeads | null | undefined) {
	const { teams, editors } = holders(what, team);
	const own = teams.includes(team) ? team : (teams[0] ?? 'admin');
	const key = !who?.names[own]?.length && who?.names.admin?.length ? 'admin' : own;
	return { teams, editors, own, key, list: who?.names[key] ?? [] };
}
export const leadNames = (
	team: string,
	what: WhoCanWhat,
	who: WhoLeads | null | undefined
): readonly string[] => whom(team, what, who).list;

/** The sentence in parts, so the names can stand out. `names` is '' when nobody can be named. */
export function whoCanParts(
	team: string,
	what: WhoCanWhat,
	who: WhoLeads | null | undefined
): { says: string; names: string; after: string } {
	const { does } = WHO_CAN[what];
	const { teams, editors, own, key, list } = whom(team, what, who);
	const names = namesInWords(list);
	const many = list.length > 1;
	// Nobody of its own to name, and the admins may be: "Jordan, the hub's admin, can too."
	const help = `, the hub's ${many ? 'admins' : 'admin'}, can too.`;
	if (teams.length > 1) {
		const all = teams.length === LEAD_TEAMS.length;
		const leaders = all
			? 'leaders'
			: `${namesInWords(teams.map((t) => TEAM_LABELS[t] ?? t))} leaders`;
		const says = `Only ${leaders}${editors ? ' and editors' : ''} can ${does}.`;
		if (!names) return { says, names, after: '' };
		const lead = ` ${many ? 'lead' : 'leads'} the ${teamInWords(own)}.`;
		return { says, names, after: key === own ? lead : help };
	}
	const [one] = teams;
	const whose = one ? `the ${teamInWords(one)}'s` : "the hub's";
	const word = one ? 'leader' : 'admin';
	if (!names || key !== own) {
		const says = `Only ${one ? `a leader of the ${teamInWords(one)}` : 'a hub admin'} can ${does}.`;
		return { says, names, after: names ? help : '' };
	}
	return { says: `Only ${whose} ${word}${many ? 's' : ''} can ${does}:`, names, after: '.' };
}

/** The same sentence as one string: a tooltip, a label, a test. */
export function whoCanWords(
	team: string,
	what: WhoCanWhat,
	who: WhoLeads | null | undefined
): string {
	const p = whoCanParts(team, what, who);
	return p.names ? `${p.says} ${p.names}${p.after}` : p.says;
}

/** Is there somebody this reader can write to about it, in the hub? */
export function mayWrite(
	team: string,
	what: WhoCanWhat,
	who: WhoLeads | null | undefined
): boolean {
	if (who?.write === 'direct') return who.direct.includes(whom(team, what, who).key);
	return who?.write === 'ask';
}

/** The button beside the sentence: the shared conversation by its own name (chat.ts), or the people. */
export function writeWords(
	team: string,
	what: WhoCanWhat,
	who: WhoLeads | null | undefined
): string {
	if (who?.write !== 'direct') return 'Ask the leaders';
	const names = leadNames(team, what, who);
	return names.length === 1 ? `Write to ${names[0]}` : 'Write to them';
}

/** The key `?/lead` takes: which leaders a direct note is for. */
export const writeTeam = (
	team: string,
	what: WhoCanWhat,
	who: WhoLeads | null | undefined
): string => whom(team, what, who).key;

/**
 * The message as it is posted: what it is about on a line of its own, a link to the page where there
 * is one (`link`, a whole address), then the person's words.
 */
export function noteBody(about: string, words: string, link = ''): string {
	const what = about.trim();
	if (!what) return words.trim();
	const said = link ? `[${what.replace(/[[\]\n]/g, '')}](${link})` : what;
	return `About ${said}:\n${words.trim()}`;
}
