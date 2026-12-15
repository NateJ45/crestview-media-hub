// The home base (docs/TEAMS-PLAN.md "Home base"): shared shapes. Pure, no bindings. Each module
// is one small file in this folder that looks at a `HomeInput` and either says nothing (null:
// the card is not drawn) or returns a plain view the page draws. `modulesFor` (index.ts) picks
// and orders them per person. Adding module 3, 4 or 8, or Sunday mode, is: a file here, one
// line in `registry.ts`, a view type below(the module home is retired and drawn by nothing).
import type { AnyRole } from '#lib/capabilities.js';
import type { TeamId, Membership } from '#lib/teams.js';
import type { InviteKey, InviteWords } from '#lib/invites.js';
import type { HomePhase } from '#lib/service-day.js';
import type { SundayData, SundayView } from './sunday/types.js';
import type { ShootDayData } from './shoot-day.js';
import type { FaithHome } from '#lib/faith/view.js';
import type { PrayNowView } from '#lib/faith/pray-now.js';
import type { CreativeFacts, CreativeRow } from './creative.js';

/** The modules by number in the plan (1 greeting ... 10 get set up). */
export const MODULE_IDS = [
	'greeting', // 1
	'next', // 2
	'resume', // 3 (step 4b)
	'note', // 4 (step 4c)
	'new-since', // 5
	'team-week', // 6
	'together', // 7
	'pray', // Pray now: the office the church clock is in, for the Daily Office opt-in
	'faith', // today's reading, prayer and catechism (docs/CHAT-NEXT-PLAN.md section 6)
	'invite', // 8 (step 4c)
	'help', // 9
	'set-up', // 10
	'chat', // 11 (chat build B)
	'places', // 12: Go to, a tile per place in the person's menu (2026-12-06)
	'creative', // the Creative workspace's rows (docs/CREATIVE-SPLIT-PLAN.md step 3)
	'shoot-day', // the lead on a shoot day (docs/SHOOT-DAY-PLAN.md part 6)
	// Sunday mode (step 4d): one per phase of a service day, each drawn only in its own phase.
	'sunday-eve',
	'sunday-arrive',
	'sunday-during',
	'sunday-after'
] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

/** The kinds of home the plan's persona table describes. */
export type Persona =
	'coordinator' | 'avCreative' | 'av' | 'creative' | 'social' | 'youth' | 'other';

export interface HomePerson {
	/** Roster name ('' off the Roster). Shown by first name only. */
	rota: string;
	/** The viewer's roles (base, grants and team roles): capabilities are asked with `can`. */
	roles: readonly AnyRole[];
	/** Their teams, from `teamsFor` (derived ones carry `derived`). */
	teams: readonly Membership[];
	/** Set while home is drawn in the Creative workspace. */
	workspace?: 'creative';
}

/** Something new, one line, linking on. `sem` is a key in #lib/semantics.ts. */
export interface NewItem {
	kind: 'news' | 'recap' | 'guide' | 'course' | 'people' | 'shoot' | 'post';
	sem: string;
	text: string;
	href: string;
	/** ISO instant, to order and to cut at the visit mark. */
	at: string;
}

/** A picture that passed `isPublicReady` (the loader drops every other one). */
export interface ClearedPicture {
	id: string;
	src: string;
	alt: string;
}

/** What the home loader gathers (src/lib/server/home-data.ts). Counts and first names only. */
export interface HomeData {
	/** Today, yyyy-MM-dd, church clock. */
	today: string;
	/** A live run is on (`currentRun`): home shows modules 1, 2 and 9 only. */
	live: boolean;
	/** The next Sunday with a job for this person (or a planned first Sunday), else null. */
	next: {
		date: string;
		roles: string[];
		/** The first service time as the card shows it, or null. */
		time: string | null;
		shadow: boolean;
	} | null;
	/** The newcomer welcome is up (it leads, as today). */
	welcome: boolean;
	/** Posts on this week's desk (main account), a count. */
	deskPosts: number;
	/** The cut for "New since": the person's last visit, never older than 30 days. */
	since: string;
	/** Their last visit left nothing new (so "All caught up" is not said twice). */
	quietBefore: boolean;
	news: NewItem[];
	/** The latest recap with a part of the reader's own, if it is newer than `since`. */
	recapNew: NewItem | null;
	guides: NewItem[];
	courses: NewItem[];
	/** First names of people new to the team, in the directory and not hidden. */
	welcomed: { name: string; at: string }[];
	/** Shoots still to come and open (title, date, spots left). */
	shoots: { id: string; title: string; date: string; spots: number; createdAt: string }[];
	/** Posts that went out this week: a title and a cleared picture, never a maker. */
	posts: { id: string; title: string; postedAt: string; picture: ClearedPicture | null }[];
	/** Recent pictures cleared for public use. */
	photos: ClearedPicture[];
	/** The last recap of a Sunday (any, with the reader's own part when they served). */
	recap: { date: string; served: number; own: boolean } | null;
	/** The team's month, counts only. */
	together: { sundays: number; posts: number; lessons: number; shoots: number };
	/** How many quick help cards the person's job has. */
	helpCards: number;
	/** "Get set up" and the phone hint, decided by the page as today. */
	setUp: 'card' | 'install' | null;
	/** Module 3: the last thing the person had open and has not finished (checked on load). */
	resume: ResumeItem | null;
	/** Module 3: candidate offers, from the loader; `resume.ts` orders and trims them. */
	nexts: NextOffer[];
	/** Module 4: the live coordinators' note and whether this person has read this version. */
	note?: { title: string; body: string; version: string; read: boolean } | null;
	/** Module 8: the facts the invitation rules read (counts, keys and words, never names). */
	invite?: InviteFacts;
	/** The tours off switch is on: no invitations, and the note stays folded. */
	toursOff?: boolean;
	/** Module 11: what is waiting in Chat, counts and one announcement (null: nothing to say). */
	chat?: ChatHomeFacts | null;
	/**
	 * The Creative workspace only: the person's next Sunday on the AV rota, so an empty Creative
	 * home can say when it is (flow audit package 5). Absent elsewhere.
	 */
	otherNext?: { date: string } | null;
	/** The Creative workspace's counts (absent elsewhere). */
	creative?: CreativeFacts | null;
	/** The day's faith: public-domain texts and the person's opt-ins (src/lib/server/faith.ts). */
	faith?: FaithHome | null;
}

/** Chat's own numbers for the home card (`chatHomeFor`): counts, one announcement, one link. */
export interface ChatHomeFacts {
	mentions: number;
	replies: number;
	dms: number;
	announcement: {
		who: string;
		words: string;
		place: string;
		at: string;
		href: string;
		unread: boolean;
	} | null;
	href: string;
}

/** What `invite.ts` decides from (built in src/lib/server/invites.ts). */
export interface InviteFacts {
	/** A newcomer's quiet weeks: no invitation through this day (yyyy-MM-dd), or null. */
	quietUntil: string | null;
	/** The jobs and teams the person already does (Training tab, schedule, team rows). */
	mine: InviteKey[];
	/** Open Sundays in the next 8 weeks per key (counts only; Photo, Video and Social have none). */
	open: Partial<Record<InviteKey, number>>;
	/** Keys a coordinator marked "Looking for people". */
	looking: InviteKey[];
	/** The person's live "I'm interested" rows. */
	interested: { key: InviteKey; at: string }[];
	/** When they pressed "Not now" on a key (ISO instant). */
	notNow: Partial<Record<InviteKey, string>>;
	/** The words per key (job wording or the invite row, with tokens). */
	words: Record<InviteKey, InviteWords>;
}

export interface InviteCard {
	key: InviteKey;
	name: string;
	text: string;
	time: string;
	/** The confidence line ("Someone sits beside you the first two times"). */
	need: string;
	why: string;
	learn: string;
	/** "You'd help fill 3 open Sundays." (tokens filled), or null. */
	openLine: string | null;
	/** `thanks` after "I'm interested" (with "Take it back"). */
	state: 'invite' | 'thanks';
}

/** Something started and not finished, ready to carry on. Words are plain, never a gap. */
export interface ResumeItem {
	kind: 'lesson' | 'exam' | 'drill' | 'trainer';
	/** What it is, in one line ("Mic check", "Sound basics final"). */
	title: string;
	/** Where it lives ("Sound basics", "Practice", "Sound desk trainer"). */
	where: string;
	href: string;
	/** Lessons done in its course, when it has one. */
	progress: { done: number; total: number } | null;
}

/** An offer for what to do next, worded as an offer. `interest` is the hook for step 4c. */
export interface NextOffer {
	kind: 'path' | 'lesson' | 'exam' | 'drill' | 'interest';
	/** What it is, in a few words (the job is in the meta, not repeated here). */
	text: string;
	/** The quiet line under it ("Next in your Sound path"). */
	meta?: string;
	href: string;
}

export interface HomeInput {
	person: HomePerson;
	/** The clock. Church time zone is applied inside the modules that need a time of day. */
	now: Date;
	data: HomeData;
	/** The home's phase on a service day (`homePhase`); absent or 'none' = an ordinary day. */
	phase?: HomePhase;
	/** What Sunday mode reads (retired with the module home); absent on an ordinary day. */
	sunday?: SundayData | null;
	/** The shoot the person holds a spot on today (or tomorrow after 5pm), else null. */
	shootDay?: ShootDayData | null;
}

/** What each module says. One kind per module; the page draws by kind. */
export type ModuleView =
	| { kind: 'greeting'; hello: string; name: string; line: string; welcome: boolean }
	| { kind: 'next'; empty: boolean; fold?: 'ticket' }
	| { kind: 'note'; title: string; body: string; version: string; open: boolean }
	| { kind: 'invite'; cards: InviteCard[] }
	| SundayView
	| { kind: 'resume'; resume: ResumeItem | null; nexts: NextOffer[] }
	| { kind: 'new-since'; items: NewItem[]; caughtUp: boolean }
	| { kind: 'team-week'; blocks: TeamWeekBlock[] }
	| { kind: 'together'; tiles: { label: string; value: number; word: string }[] }
	| { kind: 'faith'; faith: FaithHome; hour: number }
	| { kind: 'pray'; pray: PrayNowView }
	| { kind: 'help'; cards: number; creative?: boolean }
	| { kind: 'places' }
	| { kind: 'creative'; rows: CreativeRow[] }
	| { kind: 'shoot-day'; day: ShootDayData }
	| { kind: 'set-up'; card: 'card' | 'install' }
	| {
			kind: 'chat';
			/** Phrases like "2 mentions", "1 reply", "3 direct messages": a count, a word, never a zero. */
			phrases: string[];
			announcement: ChatHomeFacts['announcement'];
			href: string;
	  };

export type TeamWeekBlock =
	| { type: 'recap'; date: string; served: number; own: boolean; team: TeamId | 'all' }
	| { type: 'welcomed'; names: string[] }
	| { type: 'posts'; posts: HomeData['posts'] }
	| { type: 'photos'; photos: ClearedPicture[] }
	| { type: 'shoots'; shoots: { id: string; title: string; date: string; spots: number }[] };

export interface HomeModule {
	id: ModuleId;
	view: ModuleView;
}

/** One module's definition: its id and a pure builder. null = nothing to say, not drawn. */
export interface ModuleDef {
	id: ModuleId;
	build(input: HomeInput, persona: Persona): ModuleView | null;
}
