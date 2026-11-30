// The ways into the sound desk trainer (DESIGN.md "Academy", "Ways into the sound desk"):
// who gets it as a lead card on the Academy home, the trainer's modes as links, the small
// picture for the card and when a guide or lesson links to it. Pure: the server reads the
// person's own data and the render set, this decides. The trainer page itself lives at
// DESK_HREF and is guarded by DESK_CAP; every entry checks the same capability.
import { can, type AnyRole } from '#lib/capabilities.js';
import { deskImageUrl } from '#lib/desk.js';

export const DESK_HREF = '/my/learn/desk';
/** The trainer page's own guard (routes/(team)/my/learn/desk/+page.server.ts). */
export const DESK_CAP = 'practice.play';

/** Every name the booth uses for the desk, for search (the indexer and the instant list). */
export const DESK_KEYWORDS =
	'desk sound desk x32 mixer mixing console soundboard sound board eq equaliser equalizer gain fader trainer';

/** May this person see any way into the trainer? The same rule as the page. */
export const mayOpenDesk = (roles: readonly AnyRole[] | undefined): boolean =>
	can(roles ?? [], DESK_CAP);

/**
 * The lead card goes to someone whose own Sound path or training includes Sound: learning or
 * trained on the Training tab, or a Sound step already ticked (the Academy's `mine`). Only
 * the person's own rows; everyone else gets the normal card lower down.
 */
export function deskLeadFor(jobs: readonly { job: string; mine: boolean }[]): boolean {
	return jobs.some((j) => j.job === 'sound' && j.mine);
}

export interface DeskMode {
	id: 'explore' | '3d' | 'try' | 'check';
	label: string;
	/** A link to the trainer at this mode, or null when the mode has no address of its own. */
	href: string | null;
	what: string;
}

/**
 * The trainer's modes, in the order a learner meets them. Rotate in 3D is a button inside
 * Explore with no address of its own, so it is named there, not linked twice. A new mode with
 * an address in DeskModes joins this list.
 */
export const DESK_MODES: readonly DeskMode[] = [
	{
		id: 'explore',
		label: 'Explore',
		href: DESK_HREF,
		what: 'Every control, one at a time: what it does and when you touch it on a Sunday.'
	},
	{
		id: '3d',
		label: 'Rotate in 3D',
		href: null,
		what: 'Inside Explore: turn the desk round to see it from any side.'
	},
	{
		id: 'try',
		label: 'Try it',
		href: `${DESK_HREF}?mode=try`,
		what: 'Set the gain against a meter, shape the EQ and bring a fader up to unity.'
	},
	{
		id: 'check',
		label: 'Check yourself',
		href: `${DESK_HREF}?mode=check`,
		what: 'Find the control the question asks for. Your own score only.'
	}
];

/** The card's one line, true to the modes that exist today. */
export function deskLine(modes: readonly DeskMode[] = DESK_MODES): string {
	return modes.some((m) => m.id === 'check')
		? 'See every control, try the gain, EQ and fader, then test yourself.'
		: 'See every control, then try the gain, EQ and fader.';
}

/** The small picture: its dark (studio) render and, where the set has one, the light twin. */
export interface DeskPicture {
	dark: string;
	light: string | null;
	alt: string;
}

/** Views to show on the card, best first: straight down reads best small. */
const CARD_VIEWS = ['top-down', 'operator-seat'];

/**
 * The card's picture from the render set in use (`desk/current.json` and its `set.json`), or
 * null (the card then shows the flat drawing). Only views the trainer knows are taken.
 */
export function deskPicture(
	set: { version: string; views: readonly string[]; light: readonly string[] } | null
): DeskPicture | null {
	if (!set) return null;
	const view = CARD_VIEWS.find((v) => set.views.includes(v));
	if (!view) return null;
	return {
		dark: deskImageUrl(set.version, view),
		light: set.light.includes(view) ? deskImageUrl(set.version, view, 'light') : null,
		alt:
			view === 'top-down'
				? 'The sound desk from straight above.'
				: "The sound desk from the operator's chair."
	};
}

const DESK_WORDS = /\b(desk|x32|mixer|mixing console|soundboard|sound board|fader|faders|gain)\b/i;

/** Does this text talk about the desk? Used for the guide and lesson link, never to rewrite. */
export const mentionsDesk = (text: string): boolean => DESK_WORDS.test(text);

/**
 * A guide gets one "Open the desk trainer" link in its aside when it is a Sound guide that
 * talks about the desk. The guide's own words are never touched.
 */
export function guideLinksDesk(g: {
	area: string;
	jobs: readonly string[];
	title: string;
	body: string;
}): boolean {
	return (g.area === 'sound' || g.jobs.includes('sound')) && mentionsDesk(`${g.title}\n${g.body}`);
}

/** A lesson of a Sound course that talks about the desk gets the same one link. */
export function lessonLinksDesk(job: string | null, title: string, body: string): boolean {
	return job === 'sound' && mentionsDesk(`${title}\n${body}`);
}
