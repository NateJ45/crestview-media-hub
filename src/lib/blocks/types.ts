// The public page builder: a page is SEO plus an ordered list of blocks. Blocks are plain
// data (strings, string lists, links, photo refs, a few fixed choices), never markup or CSS,
// so they can be stored, validated and edited. Each type has one renderer in
// src/lib/components/blocks and one entry in registry.ts. DESIGN.md "Public pages and blocks".
import type { JobKey } from '#lib/content/hub.js';
import type { Crew } from '#lib/content/sunday.js';
import type { SubsplashLive } from '#lib/subsplash.js';
import type { FormTeam, PublicTeam } from '#lib/content/teams.js';

export type Link = { label: string; href: string };

/** A picture from the media library: `media:<id>`, id = the photo stem. null = drawn panel. */
export type PhotoRef = string | null;

/** Where a block sits on the home dashboard grid (`.dash`): the s-/m- span classes. */
export const SPANS = ['s-3 m-6', 's-4 m-6', 's-5 m-12', 's-7 m-12', 's-12 m-12'] as const;
export type Span = (typeof SPANS)[number];
/** Whose faces a questions block shows: the AV leaders or the Creative team's leads. */
export const LEADER_GROUPS = ['coordinators', 'creativeLeads', 'worshipLeads'] as const;
export type LeaderGroup = (typeof LEADER_GROUPS)[number];

export const JOB_KEYS = [
	'sound',
	'pp',
	'stream',
	'cam',
	'photo',
	'video'
] as const satisfies readonly JobKey[];
export const CREWS = [...JOB_KEYS, 'team'] as const satisfies readonly Crew[];
export const NEWS_TONES = ['svcC', ...JOB_KEYS] as const;

type Base = { id: string; hidden?: boolean };

/** A label and a sentence: the join facts, the try page's three steps. */
export type Fact = { title: string; text: string };

export type JobItem = {
	key: JobKey;
	name: string;
	text: string;
	/** The time it asks, in one line. */
	time: string;
	when: string;
	need: string;
	cta: string;
	photo: PhotoRef;
	/** story variant: why people do it, in a sentence or two. */
	why?: string;
	/** story variant: what you learn, in a sentence or two. */
	learn?: string;
	/** A short clip that plays over the picture, `media:<id>` (missing = the picture shows). */
	clip?: string;
};

export type StepItem = {
	title: string;
	text: string;
	/** When it happens (timeline) or how much it asks (accordion). */
	meta: string;
	/** An icon name from Icon.svelte, or '' for none. */
	icon: string;
	/** Timeline badges; the first sets the colour. */
	tags: Crew[];
	photo: PhotoRef;
	link: Link | null;
	/** day variant: the time of day, e.g. "9:15" (tokens such as {streamTimes} allowed). */
	time?: string;
	/** stack variant: up to 4 short "what happens" lines under the words. */
	points?: string[];
	/** stack variant: a drawn hub screen rising out of the picture. */
	screen?: HubScreen;
	/** stack variant: where to go, as a "Where" pill beside the time ({rooms} allowed). Empty = no pill. */
	place?: string;
	/** stack variant: one sentence of directions under the Where pill. Empty = nothing drawn. */
	find?: string;
};

export type NewsItem = {
	when: string;
	tone: (typeof NEWS_TONES)[number];
	text: string;
	link: Link | null;
};

export type ListItem = { title: string; meta: string; href: string };

/** A video from the media library: `media:<id>`. null = none (the stills play instead). */
export type VideoRef = string | null;

/** One picture of the reel hero's fallback reel. */
export type StillItem = { photo: PhotoRef };

/** One solid panel of the job card fan: a big figure and a short phrase. */
export type PanelItem = { big: string; text: string };

export type HeroBlock = Base & {
	type: 'hero';
	/** photo: the full-bleed home hero; page: the plain page header; reel: the cinematic video hero;
	 * film: the dark full-screen film hero (public redesign; uses title, lede, buttons, photo, video, videoTall). */
	variant: 'photo' | 'page' | 'reel' | 'film' | 'plate' | 'cover';
	title: string;
	lede: string;
	photo: PhotoRef;
	/** photo variant: the first is the white button, the second a plain link. */
	buttons: Link[];
	/** page variant: badges under the lede; the first is green. */
	badges: string[];
	/** photo variant: the This Sunday card beside the words (live). */
	sunday: 'show' | 'hide';
	/** reel variant: the giant words the footage plays through. */
	knockout?: string;
	/** reel variant: landscape 16:9 footage; empty = the stills play instead. */
	video?: VideoRef;
	/** reel variant: 9:16 footage for phones. */
	videoTall?: VideoRef;
	/** reel variant: up to 8 pictures, the fallback reel and the video's poster. */
	stills?: StillItem[];
	/** reel variant: the film strip of the AV jobs under the hero. */
	jobs?: 'show' | 'hide';
	/** film variant: 'teams' draws the team strip at the foot (three names, the footage in three
	 * chapters). Missing or 'none' = no strip. */
	chapters?: 'teams' | 'none';
	/** film variant with chapters: one clip per team, played in order (AV, Creative, Worship). If
	 * any is not ready the single film plays and the strip is plain links. */
	chapterAv?: VideoRef;
	chapterCreative?: VideoRef;
	chapterWorship?: VideoRef;
	/** plate variant: the jobs named under the title, each in its colour (public lift step 10: the Creative page cover). */
	marks?: HeroMark[];
	/** cover variant: the ways in named on the first screen (a label, one short line, a link), up to 3 (public lift step 11: the Worship page). */
	ways?: HeroWay[];
};

/** One way in named on the cover hero: the choice, one short line, and where it goes. */
export type HeroWay = { label: string; text: string; href: string };

/** One job named on the plate hero: its key (name and colour come from the job), one short line, a link. */
export type HeroMark = { job: JobKey; text: string; href: string };

export type JobCardsBlock = Base & {
	type: 'jobCards';
	/** cards: the home grid of four; fan: overlapping tilted cards; tabs: the jobs page tabs, panels and guides;
	 * story: one big card per job with why, what you learn and a clip; carousel: a row of big names, the
	 * current one centred, its picture and words beside (the story fields). */
	variant: 'cards' | 'fan' | 'tabs' | 'story' | 'carousel';
	/** tabs: may use {job}, the open tab's job name. */
	title: string;
	lede: string;
	link: Link | null;
	/** tabs: said after the time it asks. */
	timeNote: string;
	jobs: JobItem[];
	/** fan: the solid panels between the photo cards. */
	panels?: PanelItem[];
	span?: Span;
};

export type OpenRolesBlock = Base & {
	type: 'openRoles';
	/** card: the boxed card; line: one quiet line (public redesign). Missing = card. */
	variant?: 'card' | 'line';
	title: string;
	figure: string;
	link: Link | null;
	/** Shown when every job is covered. */
	coveredText: string;
	/** Shown when there are gaps; {job} is the job that needs the most help. */
	neededText: string;
	button: Link;
	span?: Span;
};

export type ThisSundayBlock = Base & {
	type: 'thisSunday';
	/** onAir: the live and next lamp row (watch page). */
	variant: 'onAir';
	span?: Span;
};

export type PhotoBlock = Base & {
	type: 'photo';
	/** story: a photo beside a heading, a paragraph and links. */
	variant: 'story';
	photo: PhotoRef;
	title: string;
	text: string;
	rows: ListItem[];
	span?: Span;
};

export type TextBlock = Base & {
	type: 'text';
	/** tint: a soft tinted card holding one paragraph. */
	variant: 'tint';
	text: string;
	span?: Span;
};

export type StepsBlock = Base & {
	type: 'steps';
	/** timeline: the week (with the at-a-glance card); accordion: open one at a time; facts: three boxes; faq: ruled question rows;
	 * day: a Sunday morning hour by hour (a time and a picture per step); stack: the same steps as
	 * panels that stack up as you scroll, on the dark band after the hub glimpse;
	 * process: a sticky heading beside numbered step cards, the one in view lit (Creative). */
	variant: 'timeline' | 'accordion' | 'facts' | 'faq' | 'day' | 'stack' | 'process';
	/** facts and faq: a heading above (optional, so stored pages still validate). */
	title?: string;
	items: StepItem[];
	/** timeline: the card beside the steps. */
	asideTitle: string;
	asideText: string;
	/** timeline: the last line when a service streams; {liveTime} is its time. */
	endText: string;
	/** accordion: the tinted note under the list; faq: a line under the heading. */
	note: string;
	/** accordion: said in a step with no link. */
	ask: string;
	/** faq: the picture beside the heading (optional; none draws no picture). */
	photo?: PhotoRef;
	/** faq: "Who to look for" under the note, a face and first name per leader: the AV leaders
	 * (Setup C10) or the Creative leads (Hub settings). Absent draws no faces. */
	faces?: LeaderGroup;
	span?: Span;
};

export type QuoteBlock = Base & {
	type: 'quote';
	text: string;
	cite: string;
	span?: Span;
};

export type CtaBlock = Base & {
	type: 'cta';
	title: string;
	lede: string;
	facts: Fact[];
	button: Link;
	/** secondary when the page's own primary action sits higher up. */
	emphasis: 'primary' | 'secondary';
	ask: string;
	/** extra: more room above it (after a tinted card). */
	spacing: 'normal' | 'extra';
	/** A short phrase that drifts across the band; empty or missing = none. */
	marquee?: string;
};

export type TryFormBlock = Base & {
	type: 'tryForm';
	/** home: words and facts beside the form; page: the /try page with its three steps; closing: the dark closing form (public redesign). */
	variant: 'home' | 'page' | 'closing';
	/** Which team's jobs come first (its page); 'all' or missing = a team step first (home, /try). */
	team?: FormTeam;
	title: string;
	lede: string;
	/** home: the facts; page: the numbered steps. */
	items: Fact[];
	photo: PhotoRef;
	formTitle: string;
	/** closing: a library photo or muted clip (`media:<id>`) behind the panel; empty = CLOSING_BACKDROP. Only shown when public ready. */
	backdrop?: string;
};

export type VideoBlock = Base & {
	type: 'video';
	/** The player (the Subsplash embed) or, without one, a big link to the stream. */
	stageTitle: string;
	stageText: string;
	sideTitle: string;
	sideText: string;
	/** The live stream, past services, then YouTube. */
	buttons: Link[];
	note: string;
};

export type VerseBlock = Base & {
	type: 'verse';
	title: string;
	/** The NRSV notice is not a field: it always shows with the verse (hub.ts). */
	text: string;
	reference: string;
	span?: Span;
};

/** Whether a block shows in full or sits closed behind one row (`public/FoldRow`). */
export const FOLDS = ['open', 'folded'] as const;
export type Fold = (typeof FOLDS)[number];
/** Guides also have `browse`: a row whose picture opens as it scrolls by, the list behind one button (Learn). */
export const GUIDE_FOLDS = [...FOLDS, 'browse'] as const;
export type GuideFold = (typeof GUIDE_FOLDS)[number];

export type GuidesBlock = Base & {
	type: 'guides';
	/** starters: a home card; startHere: one video per job; byJob: filtered by job chips; general: the room; creative: the free photo and video lessons (links only); index: every lesson on one numbered list grouped by job (Learn, step 8 of the public lift). */
	variant: 'starters' | 'startHere' | 'byJob' | 'general' | 'fly' | 'creative' | 'index';
	title: string;
	lede: string;
	figure: string;
	link: Link | null;
	/** fly: the centred statement that blurs away as the cards fly in. */
	statement?: string;
	/** `folded`: the block sits behind one ruled row, closed until opened; `browse`: see GUIDE_FOLDS. Missing = `open`. */
	fold?: GuideFold;
	/** browse: the row's picture (`media:<id>`); empty or missing = the usual one for the list. */
	photo?: PhotoRef;
	span?: Span;
};

/** One picture or video of the moments showcase: `media:<id>` and its caption (empty = the media's own alt text). */
export type MomentItem = { media: string; caption: string };

export type MomentsBlock = Base & {
	type: 'moments';
	title: string;
	items: MomentItem[];
	/** How many of the first items make the thumbnail strip and the featured sequence. */
	featured?: number;
	/** band: a lead picture and two beside it; strip: a swipe strip; gallery: rows that slide as you scroll, each picture opens bigger. Missing = band. */
	layout?: 'band' | 'strip' | 'gallery';
	/** gallery only: show = a numbered index of the year's events (ruled rows, a thumbnail each) before the wall; each row opens that event's pictures. Missing = hide. */
	index?: 'show' | 'hide';
};

export type ManifestoBlock = Base & {
	type: 'manifesto';
	photo: PhotoRef;
	/** Up to 5 short paragraphs that ink in as you scroll. */
	lines: string[];
};

export type NewsBlock = Base & {
	type: 'news';
	title: string;
	items: NewsItem[];
	span?: Span;
};

export type DeskTourBlock = Base & {
	type: 'deskTour';
	title: string;
	lede: string;
	fold?: Fold;
};

export type SignInBlock = Base & {
	type: 'signIn';
	title: string;
	text: string;
	perks: string[];
	button: Link;
	otherTitle: string;
	otherText: string;
	otherButton: Link;
};

export const GALLERY_SIZES = ['normal', 'wide', 'tall'] as const;
export type GallerySize = (typeof GALLERY_SIZES)[number];

/** One picture of a gallery: the photo, a short caption (never a name) and its tile shape on desktop. */
export type GalleryItem = { photo: PhotoRef; caption: string; size: GallerySize };

export type GalleryBlock = Base & {
	type: 'gallery';
	title: string;
	lede: string;
	/** 2 to 9 pictures. The first leads the desktop mosaic. A missing or unreleased one draws a panel. */
	items: GalleryItem[];
};

/** A big statement: a small label, up to 4 lines, a closing line and up to 4 pictures. */
export type StatementBlock = Base & {
	type: 'statement';
	eyebrow: string;
	/** Up to 4 short lines. */
	lines: string[];
	closing: string;
	/** Up to 4 pictures. */
	photos?: StillItem[];
};

export const HUB_SCREENS = [
	'path',
	'lesson',
	'badges',
	'thisSunday',
	'sundays',
	'cover',
	'live',
	'help',
	'practice',
	'welcome'
] as const;
export type HubScreen = (typeof HUB_SCREENS)[number];

/** One drawn screen of the hub, with its caption. */
export type HubPreviewScreen = { screen: HubScreen; caption: string };

/** One step of the hub glimpse, with up to three short "what you get" lines (cards style). */
export type HubStep = Fact & {
	points?: string[];
	/** cards style: a short word-led label beside the numeral ("A few Sundays"), 40 characters at most. */
	when?: string;
};

/** One stop of the cards style's "Inside the app" explorer: a drawn screen and what it does. */
export type HubTourItem = { screen: HubScreen; title: string; text: string };

/** A look inside the signed-in hub: up to 3 steps, up to 4 drawn screens and (cards style) up to 6 explorer stops. */
export type HubPreviewBlock = Base & {
	type: 'hubPreview';
	/** stage: the sticky phone driven by a list (missing = stage); cards: three cards, a photo and a hub screen in each. */
	variant?: 'stage' | 'cards';
	/** cards: the pictures behind the three cards, in step order. */
	photos?: StillItem[];
	title: string;
	lede: string;
	steps: HubStep[];
	screens: HubPreviewScreen[];
	/** cards: the heading over the explorer. */
	tourTitle?: string;
	/** cards: the "Inside the app" explorer, up to 6 stops; empty or missing = no explorer. */
	tour?: HubTourItem[];
	note: string;
};

/** One volunteer quote: the words (up to QUOTE_MAX) and the credit under them, shown exactly as typed: a first name, or a job and how long ("Sound, joined this year"). May be empty. */
export type VoiceItem = { quote: string; role: string };

export type VoicesBlock = Base & {
	type: 'voices';
	title: string;
	photo?: PhotoRef;
	/** Up to VOICES_MAX (voices.ts); shown one at a time. */
	items: VoiceItem[];
};

/** How many people can do each job (live, counts only). Rows link to /try?job=<key>. */
export type BenchBlock = Base & {
	type: 'bench';
	title: string;
	/** Inline words under the heading. */
	lede: string;
	/** The word beside a job with fewer than three trained people ("Help wanted"). */
	wantedText: string;
	/** The word beside every other job ("Room for more"). */
	roomText: string;
	/** Optional link under the list (home leaves it out). */
	button: Link | null;
};

/** The counts a figures row can show: two are read live from the bench, two are fixed facts. */
export const FIGURE_KEYS = ['trained', 'learning', 'jobs', 'teamCount'] as const;
export type FigureKey = (typeof FIGURE_KEYS)[number];

/** A band of very large totals on ruled rows (home). Counts only, never a name. */
export type FiguresBlock = Base & {
	type: 'figures';
	eyebrow: string;
	title: string;
	/** Up to 4. A live count with nothing loaded leaves its row out; no rows leaves the band out. */
	items: { figure: FigureKey; label: string }[];
	/** One line under the rows. */
	note: string;
};

/**
 * The AV page's control room (public lift step 9): a signal path of how a Sunday flows through the
 * team (stages in order, the ones with a `job` are stations that bring that job into focus), and
 * under it the jobs in a framed deck, one in focus at a time, with the live trained and learning
 * counts for that job (counts only). The path and the deck share one selection.
 */
export type ControlRoomBlock = Base & {
	type: 'controlRoom';
	eyebrow?: string;
	title: string;
	lede: string;
	/** The path's stages in order, grouped in lanes by `lane` (a stage with none joins the lane before it). A stage with a job is a station; one with none is a source or an output. */
	stages: { label: string; text: string; job?: JobKey | ''; lane?: string }[];
	/** The jobs in the deck (the story fields: why, learn, time, picture, clip). */
	jobs: JobItem[];
	/** The word beside a job with fewer than three trained people ("Help wanted"). */
	wantedText?: string;
};

/** One picture of the Creative page's selected work: a library picture, its plain caption (what) and when (an event and season, never who). */
export type WorkItem = { photo: PhotoRef; caption: string; when?: string };

/**
 * The Creative page's "Selected work" (public lift step 10): the team's photographs on an uneven two-column
 * grid (one column on phones) with generous blank space, a small figure number and a plain caption each.
 * Choosing one opens it large in a dialog with Previous and Next. Pictures that do not resolve are skipped.
 */
export type PortfolioBlock = Base & {
	type: 'portfolio';
	eyebrow?: string;
	title: string;
	lede: string;
	items: WorkItem[];
};

/** One frame of the contact sheet: a clip from the library and its plain caption. */
export type FrameItem = { media: string; caption: string };

/**
 * A contact sheet of short clips (public lift step 10): one large frame, a row of frames under it, one playing
 * at a time with a Pause. Stills under reduced motion and Save-Data. Clips that do not resolve are skipped.
 */
export type FilmStripBlock = Base & {
	type: 'filmStrip';
	eyebrow?: string;
	title: string;
	lede: string;
	items: FrameItem[];
};

/** One column of "What you'd do": a job, its words, a few short facts and a button. */
export type DoColumn = {
	job: JobKey;
	heading: string;
	text: string;
	facts: { label: string; text: string }[];
	cta: string;
};

/** "What you'd do" (public lift step 10): two jobs facing each other in their colours, each with a Try link that opens the form with the team and the job picked. */
export type JobPairBlock = Base & {
	type: 'jobPair';
	eyebrow?: string;
	title: string;
	lede: string;
	columns: DoColumn[];
};

/** One part of a line-up: an instrument or a voice, never a person. `wanted` puts the word "Wanted" beside it. */
export type LineupPart = { name: string; text: string; wanted?: 'wanted' };

/** One billed line-up: its heading, the service it plays in, a line on what it asks, its parts and a Try link. */
export type Lineup = {
	title: string;
	kicker: string;
	text: string;
	parts: LineupPart[];
	/** The band choice the Try link opens the form with: `band`, `choir` or one instrument. */
	job: 'band' | 'choir' | 'vocals' | 'keys' | 'guitar' | 'bass' | 'drums';
	cta: string;
};

/**
 * The Worship page's programme (public lift step 11): the band and the choir as two billed
 * line-ups, each a ruled list of PARTS (never people) with what it asks and a Try link that opens
 * the form with the Worship team and that choice picked. `wanted` on a part is set by a leader.
 */
export type LineupsBlock = Base & {
	type: 'lineups';
	eyebrow?: string;
	title: string;
	lede: string;
	items: Lineup[];
	/** The word beside a part marked wanted ("Wanted"). */
	wantedText?: string;
};

/** One row of the running order: when, what, and which service it is (its time and room are read live). */
export type OrderRow = {
	/** Shown when no service is named ("Midweek", "Before the service"). */
	when: string;
	/** The earlier or the later Sunday service: its time and room come from the rota, never typed. */
	service?: 'first' | 'second';
	title: string;
	text: string;
};

/** The Worship page's week as a programme's running order: time on the left on ruled rows (public lift step 11). */
export type RunningOrderBlock = Base & {
	type: 'runningOrder';
	eyebrow?: string;
	title: string;
	lede: string;
	items: OrderRow[];
	note?: string;
};

/** One line of the first-Sunday section's three parts and the path after it. */
export type FirstSundayStep = { title: string; text: string; points?: string[]; meta?: string };

/**
 * Your first Sunday, one section (public lift step 9): what happens before, on the day and after, the
 * next open Sundays from the rota (dates and times only, live) and the path that follows (watch, shadow,
 * run it). It merges the old path, first Sunday and "Sundays you could shadow" sections.
 */
export type FirstSundayBlock = Base & {
	type: 'firstSunday';
	eyebrow?: string;
	title: string;
	lede: string;
	steps: FirstSundayStep[];
	datesTitle: string;
	/** How many Sundays to show, 2 to 8. Missing = 4. */
	count?: number;
	emptyText: string;
	button: Link;
	pathTitle: string;
	path: { title: string; when: string; text: string }[];
};

/** The next Sundays a newcomer could shadow (live, dates and times only). Tiles open TryDialog. */
export type ShadowSundaysBlock = Base & {
	type: 'shadowSundays';
	title: string;
	lede: string;
	/** How many Sundays to show, 2 to 8. Missing = 4. */
	count?: number;
	/** Shown when the rota has no dates to offer. */
	emptyText: string;
	button: Link;
};

/** What a volunteer gets out of it, for teens and parents: a small bento of cards. */
export type PerksBlock = Base & {
	type: 'perks';
	title: string;
	lede: string;
	/** Up to 6. The first is the big card. */
	items: Fact[];
	/** The big card's drawing: the booth's own gear, or none. Decoration: the card's words say it. */
	art?: 'booth';
	link: Link | null;
};

/** Watch: the player when a service is on or close, a clear off-air stage the rest of the week. */
export type LiveStageBlock = Base & {
	type: 'liveStage';
	/** Over the player while a service is on ("Live now"). */
	liveTitle: string;
	/** The off-air stage's heading. */
	offTitle: string;
	offText: string;
	/** Up to 3 links: the first is the main one (past services). */
	buttons: Link[];
	note: string;
	/** The heading over the recent-services selector. Missing = "Recent services". */
	recentTitle?: string;
	/** One line under that heading. Missing = none. */
	recentText?: string;
};

/**
 * Watch: the latest sermons and the next live stream, read from Subsplash (subsplash.ts). Live
 * values only: with the feed off or nothing read yet, it draws nothing at all.
 */
export type SermonsBlock = Base & {
	type: 'sermons';
	title: string;
	lede: string;
	/** How many sermons to show, 1 to 6. Missing = 3. */
	count?: number;
	/** Under the list, e.g. every sermon on Subsplash. */
	link: Link | null;
};

/** One team on the home page's Teams block: its picture and clip, its words and its page. */
export type TeamCardItem = {
	team: PublicTeam;
	title: string;
	/** One or two sentences: what the team does on a Sunday. */
	text: string;
	/** Up to 7 short lines: the jobs, drawn as chips. */
	points: string[];
	/** The time it asks, in one line. */
	time: string;
	photo: PhotoRef;
	/** A short clip that plays over the picture, `media:<id>` (missing = the picture shows). */
	clip?: string;
	/** The team's page. */
	link: Link;
};

/**
 * The three teams as equals (home, 2026-12-09): three tall media panels; on a wide screen the one
 * you point at or focus opens wider and plays its clip, on a phone they stack and play in view.
 */
export type TeamsBlock = Base & {
	type: 'teams';
	eyebrow: string;
	title: string;
	lede: string;
	/** Exactly the three teams, in order. */
	items: TeamCardItem[];
};

export type Block =
	| HeroBlock
	| JobCardsBlock
	| OpenRolesBlock
	| ThisSundayBlock
	| PhotoBlock
	| TextBlock
	| StepsBlock
	| QuoteBlock
	| CtaBlock
	| TryFormBlock
	| VideoBlock
	| VerseBlock
	| GuidesBlock
	| NewsBlock
	| DeskTourBlock
	| SignInBlock
	| GalleryBlock
	| MomentsBlock
	| ManifestoBlock
	| StatementBlock
	| HubPreviewBlock
	| VoicesBlock
	| BenchBlock
	| FiguresBlock
	| ShadowSundaysBlock
	| ControlRoomBlock
	| FirstSundayBlock
	| PortfolioBlock
	| FilmStripBlock
	| JobPairBlock
	| LineupsBlock
	| RunningOrderBlock
	| PerksBlock
	| LiveStageBlock
	| SermonsBlock
	| TeamsBlock;

export type BlockType = Block['type'];

export type PageMeta = {
	seo: { title: string; description: string; image: string | null };
	blocks: Block[];
};

/** Things a block needs from the request (page data), never stored in the page. */
export type LiveData = {
	/** Open roles for the next eight Sundays (home). */
	roles?: { key: JobKey; job: string; sundays: number }[];
	/** How many people can do each AV job, at the end of the open-roles window (counts only). */
	bench?: { key: JobKey; job: string; trained: number; learning: number }[];
	/** Totals behind the bench, for the figures band (counts only). */
	figures?: { trained: number; learning: number };
	/** The next Sundays a newcomer could shadow (dates and service times only). */
	sundays?: {
		isoDate: string;
		date: string;
		day: string;
		month: string;
		services: { name: string; time: string }[];
	}[];
	/** The /try form's last submission and the job picked from the link. */
	form?: {
		values?: { name?: string; contact?: string; jobs?: string[]; question?: string };
		errors?: Record<string, string>;
		problem?: string | null;
	} | null;
	job?: string;
	/** /try?sunday=: the Sunday picked on a shadow tile (yyyy-mm-dd), checked on the server. */
	shadowSunday?: string | null;
	/** Watch: Subsplash's latest sermons and next live stream (only while the feed is on). */
	subsplash?: SubsplashLive;
};
