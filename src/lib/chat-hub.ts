// Chat build C (docs/CHAT-NEXT-PLAN.md sections 2, 2b, 2c, 4 and 7; README "Team chat"): rooms that
// make themselves, the Hub bot's lines and commands, and the Slack-style tools. Pure and
// import-light, so pages and the server share one copy; tested in chat-hub.spec.ts.
//
// Rules it keeps (docs/FEATURE-RULES.md "Team chat"):
//  - A made room is read by the people who may already see its subject: each room names the
//    capabilities that open it (any one is enough) and `accessForRoom` checks them with the room's
//    own door. Nothing here is a second list of who may read a room.
//  - A hub line is plain text written by the hub (author `hub`), never naming a person who did not
//    choose to be named, never a contact, away date or under-18 detail.
import { jobName } from '#lib/catalog.js';
import { isTeamId, TEAM_LABELS } from '#lib/teams.js';
import type { Capability } from './capabilities.js';

// ---------- categories ----------

/** The rail's categories for made rooms, in order. Team rooms keep their own groups. */
export const HUB_CATEGORIES = [
	{ key: 'info', label: 'Info' },
	{ key: 'projects', label: 'Projects' },
	{ key: 'jobs', label: 'Jobs' },
	{ key: 'learning', label: 'Learning' },
	{ key: 'kit', label: 'Kit' },
	{ key: 'faith', label: 'Faith' },
	{ key: 'newcomers', label: 'First Sundays' }
] as const;
export type HubCategory = (typeof HUB_CATEGORIES)[number]['key'] | 'sunday';

// ---------- the made rooms ----------

export interface HubRoomDef {
	slug: string;
	label: string;
	category: HubCategory;
	/** Any one of these opens the room. Empty: everyone in chat. `chat.oversee` always may. */
	read: Capability[];
	/** Who may write: everyone who reads, or only leaders (chat.oversee). */
	post: 'all' | 'leaders';
	/** "Ask the team": root messages carry a tag and an Answered mark. */
	forum?: boolean;
	/** Who can read it, in plain words, for the header. */
	seenBy: string;
	/** The welcome and rules card, shown once per person until "I've read this". */
	rules: string[];
	prompts: string[];
	/** The room's tile (semantics key). */
	sem: string;
}

const EVERYONE = 'Everyone in chat can read this room.';

export const HUB_ROOMS: readonly HubRoomDef[] = [
	{
		slug: 'announcements',
		label: 'announcements',
		category: 'info',
		read: [],
		post: 'leaders',
		seenBy: `${EVERYONE} Only leaders post here.`,
		rules: [
			'Leaders post the things everyone should know. The hub adds a line when an event is published.',
			'Reply in a thread so the room stays easy to scan.'
		],
		prompts: ['Share what is coming up this month'],
		sem: 'chat-room-info'
	},
	{
		slug: 'how-we-work',
		label: 'how-we-work',
		category: 'info',
		read: [],
		post: 'leaders',
		seenBy: `${EVERYONE} Only leaders post here.`,
		rules: [
			'The pinned links are the guides and panic cards the team uses every Sunday.',
			'Something unclear? Ask in help-desk.'
		],
		prompts: ['Pin the guide everyone should read first'],
		sem: 'chat-room-info'
	},
	{
		slug: 'help-desk',
		label: 'help-desk',
		category: 'info',
		read: [],
		post: 'all',
		forum: true,
		seenBy: EVERYONE,
		rules: [
			'Ask anything. Pick a tag so the right people see it.',
			'The asker or a leader marks a question Answered once it is sorted.',
			'Answers stay here for the next person with the same question. Nothing is emailed.'
		],
		prompts: ['How do I reset the stream?', 'Where is the spare mic kept?'],
		sem: 'chat-room-help'
	},
	{
		slug: 'cover-and-swaps',
		label: 'cover-and-swaps',
		category: 'sunday',
		read: ['team.enter'],
		post: 'all',
		seenBy: 'Everyone on the Sunday rota and the leaders can read this room.',
		rules: [
			'Open jobs and swaps show up here. It never says who dropped out.',
			'"I\'ll do it" puts you straight on the rota, if you are trained and free.'
		],
		prompts: ['Anyone free to cover next Sunday?'],
		sem: 'chat-room-crew'
	},
	{
		slug: 'shoot-board',
		label: 'shoot-board',
		category: 'projects',
		read: ['shoots.read'],
		post: 'all',
		seenBy: 'The Creative team and the leaders can read this room.',
		rules: ['New shoots arrive as lines. Claim a spot on the shoot board.'],
		prompts: ['Who is free for a shoot this month?'],
		sem: 'chat-room-creative'
	},
	{
		slug: 'social-desk',
		label: 'social-desk',
		category: 'projects',
		read: ['social.read'],
		post: 'all',
		seenBy: 'The social desk and the leaders can read this room.',
		rules: ['Talk about posts in progress here. The youth account never shows here.'],
		prompts: ['Which post should go out this week?'],
		sem: 'chat-room-creative'
	},
	{
		slug: 'worship-order',
		label: 'worship-order',
		category: 'projects',
		read: ['worship.manage'],
		post: 'all',
		seenBy: 'The people who look after the order of worship can read this room.',
		rules: ['The hub says when an order of worship is in, read, changed or checked.'],
		prompts: ['Is the 11:00 order in yet?'],
		sem: 'chat-room-worship'
	},
	{
		slug: 'academy',
		label: 'academy',
		category: 'learning',
		read: [],
		post: 'all',
		seenBy: EVERYONE,
		rules: ['Ask questions about anything you are learning. New guides arrive as lines.'],
		prompts: ['Which guide helped you most when you started?'],
		sem: 'chat-room-learn'
	},
	{
		slug: 'gear-and-faults',
		label: 'gear-and-faults',
		category: 'kit',
		read: ['gear.read'],
		post: 'all',
		seenBy: 'Everyone who can see the gear list, and the leaders, can read this room.',
		rules: [
			'New faults and upkeep that comes due arrive as lines.',
			'To report a fault, use "Report a fault" on a message or the Gear page.'
		],
		prompts: ['Has anyone seen the spare HDMI?'],
		sem: 'chat-room-kit'
	},
	{
		slug: 'wishlist',
		label: 'wishlist',
		category: 'kit',
		read: ['gear.read'],
		post: 'all',
		seenBy: 'Everyone who can see the gear list, and the leaders, can read this room.',
		rules: ['New wishes arrive as lines. Vote on the Gear page.'],
		prompts: ['What would make Sundays easier?'],
		sem: 'chat-room-kit'
	},
	{
		slug: 'devotions',
		label: 'devotions',
		category: 'faith',
		read: [],
		post: 'all',
		seenBy: EVERYONE,
		rules: ['The day’s reading arrives once a day. Reply if something stood out.'],
		prompts: ['Something from today’s reading that stayed with me'],
		sem: 'chat-room-faith'
	},
	{
		slug: 'prayer',
		label: 'prayer',
		category: 'faith',
		read: [],
		post: 'all',
		seenBy: EVERYONE,
		rules: [
			'Share what you would like the team to pray for. Nothing here is pushed to phones with its words, searched outside the room or sent to any AI.',
			'Would rather only the leaders knew? Use Ask the leaders instead.'
		],
		prompts: ['Please pray for'],
		sem: 'chat-room-faith'
	}
];

export const HUB_SLUGS = HUB_ROOMS.map((r) => r.slug);
export const hubRoomId = (slug: string) => `hub:${slug}`;
export const hubDef = (roomId: string): HubRoomDef | null =>
	roomId.startsWith('hub:') ? (HUB_ROOMS.find((r) => r.slug === roomId.slice(4)) ?? null) : null;

/** The rooms whose words never leave the room (no push words, no search outside, no model). */
export const PRIVATE_HUB_ROOMS = ['hub:prayer'] as const;
export const isPrivateHubRoom = (roomId: string) =>
	(PRIVATE_HUB_ROOMS as readonly string[]).includes(roomId);

// ---------- job sub-rooms, from the Training tab ----------

/** The Training tab's job columns (training table), each a sub-room for people trained or learning. */
export const JOB_ROOMS = [
	{
		key: 'camera',
		/** The job's name, lower case, as the room is titled. */
		get label() {
			return jobName('camera').toLowerCase();
		},
		job: 'Camera'
	},
	{
		key: 'sound',
		/** The job's name, lower case, as the room is titled. */
		get label() {
			return jobName('sound').toLowerCase();
		},
		job: 'Sound'
	},
	{
		key: 'pro',
		/** The job's name, lower case, as the room is titled. */
		get label() {
			return jobName('pro').toLowerCase();
		},
		job: 'ProPresenter'
	},
	{
		key: 'stream',
		/** The job's name, lower case, as the room is titled. */
		get label() {
			return jobName('stream').toLowerCase();
		},
		job: 'Stream'
	},
	{
		key: 'photo',
		/** The job's name, lower case, as the room is titled. */
		get label() {
			return jobName('photo').toLowerCase();
		},
		job: 'Photo'
	},
	{
		key: 'video',
		/** The job's name, lower case, as the room is titled. */
		get label() {
			return jobName('video').toLowerCase();
		},
		job: 'Video'
	}
] as const;
export type JobRoomKey = (typeof JOB_ROOMS)[number]['key'];
export const jobRoomId = (key: JobRoomKey) => `job:${key}`;
export const jobDef = (roomId: string) =>
	roomId.startsWith('job:') ? (JOB_ROOMS.find((j) => j.key === roomId.slice(4)) ?? null) : null;
/** Trained or learning counts; "Not trained" or a blank does not. */
export const inJobRoom = (word: string | null | undefined) =>
	['trained', 'training'].includes((word ?? '').trim().toLowerCase());

/** A newcomer's First Sunday room (`first:<12 hex>`): open for two weeks after their first Sunday. */
export const FIRST_OPEN_DAYS = 14;
/** Read only after that for another two weeks, then only leaders. */
export const FIRST_READ_DAYS = 28;
export const isFirstRoomId = (v: string) => /^first:[a-f0-9]{12}$/.test(v);

// ---------- hub lines (section 2c) ----------

/** Every kind of line the hub posts. Each can be switched off in leader settings. */
export const LINE_KINDS = [
	{ kind: 'worship-order', label: 'An order of worship is in, read, changed or checked' },
	{ kind: 'guide', label: 'A guide or lesson is published' },
	{ kind: 'checklist', label: 'A checklist changes' },
	{ kind: 'rota', label: 'The rota changes for a Sunday' },
	{ kind: 'recap', label: 'The Sunday recap is ready' },
	{ kind: 'live', label: 'A live run starts or ends' },
	{ kind: 'shoot', label: 'New shoots, claims and uploads' },
	{ kind: 'social', label: 'Social cards move to Ready or Posted' },
	{ kind: 'event', label: 'An event is published' },
	{ kind: 'news', label: 'Team news goes up' },
	{ kind: 'fault', label: 'Faults reported or fixed' },
	{ kind: 'upkeep', label: 'Upkeep is due' },
	{ kind: 'wish', label: 'A new wish for the gear list' },
	{ kind: 'problem', label: '"Something’s wrong?" reports' },
	{ kind: 'sync', label: 'The rota has not synced for an hour (Leaders)' },
	{ kind: 'enquiry', label: 'Someone asked about joining (Leaders)' },
	{ kind: 'devotions', label: 'The day’s reading in devotions' },
	{ kind: 'outside', label: 'Outside services (Planning Center, YouTube, booth checks...)' },
	{ kind: 'webhook', label: 'Lines from incoming webhooks' },
	{ kind: 'workflow', label: 'Lines from workflows' },
	{ kind: 'stream', label: 'Booth stream status in crew rooms' },
	{ kind: 'pin', label: 'A message is pinned in a room (no name)' },
	{ kind: 'rename', label: 'A room is renamed' }
] as const;
export type LineKind = (typeof LINE_KINDS)[number]['kind'];
export const isLineKind = (v: unknown): v is LineKind =>
	typeof v === 'string' && LINE_KINDS.some((k) => k.kind === v);

export const HUB_AUTHOR = 'hub';
export const HUB_NAME = 'Hub';
export const LINE_MAX = 280;

/** One line, printable, trimmed, at most LINE_MAX characters. */
export function cleanLine(v: unknown): string {
	if (typeof v !== 'string') return '';
	const t = v
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u001f\u007f]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return t.length <= LINE_MAX ? t : `${t.slice(0, LINE_MAX - 1).trimEnd()}…`;
}

/** Only a path inside the hub is kept as a line's link. */
export const cleanPath = (v: unknown): string =>
	// eslint-disable-next-line no-control-regex
	typeof v === 'string' && /^\/(?![/\\])[^\s\u0000-\u001f]{0,300}$/.test(v) ? v : '';

/** A stable key for "once per thing": the thing's id and version. */
export const lineKey = (kind: LineKind, ...parts: (string | number)[]) =>
	[kind, ...parts.map((p) => String(p).replace(/[^A-Za-z0-9._@:-]+/g, '-'))]
		.join(':')
		.slice(0, 180);

// ---------- forum (help-desk) ----------

export const FORUM_TAGS = ['Camera', 'Sound', 'ProPresenter', 'Stream', 'Photo', 'Video', 'Other'];
export const isForumTag = (v: unknown): v is string =>
	typeof v === 'string' && FORUM_TAGS.includes(v);

// ---------- slash commands (section 2b) ----------

export const COMMANDS = [
	{ name: 'whos-on', usage: '/whos-on', help: 'This Sunday’s crew for this room (crew rooms)' },
	{ name: 'cover', usage: '/cover', help: 'Open "I can’t make it" and the cover list' },
	{ name: 'away', usage: '/away', help: 'Open your away dates' },
	{ name: 'checklist', usage: '/checklist', help: 'Open your job’s checklist' },
	{ name: 'gear', usage: '/gear <words>', help: 'Find a gear item and where it lives' },
	{
		name: 'poll',
		usage: '/poll <question> | <choice> | <choice>',
		help: 'Post a poll (one vote each)'
	},
	{
		name: 'remind',
		usage: '/remind me <when> <words>',
		help: 'A reminder only you see, e.g. "/remind me tomorrow 9am bring the HDMI"'
	},
	{ name: 'help', usage: '/help', help: 'This list' }
] as const;
export type CommandName = (typeof COMMANDS)[number]['name'];

/** A typed command, or null when the words are an ordinary message. */
export function parseCommand(text: string): { name: CommandName; args: string } | null {
	const m = /^\/([a-z-]{2,12})(?:\s+([\s\S]*))?$/i.exec(text.trim());
	if (!m) return null;
	const name = m[1].toLowerCase();
	const hit = COMMANDS.find((c) => c.name === name);
	if (!hit) return name === 'whoson' ? { name: 'whos-on', args: '' } : null;
	return { name: hit.name, args: (m[2] ?? '').trim() };
}

/** `/poll a | b | c` into a question and choices, or null. */
export function parsePoll(args: string): { question: string; options: string[] } | null {
	const parts = args
		.split('|')
		.map((p) => p.trim())
		.filter(Boolean);
	if (parts.length < 3) return null;
	return { question: parts[0], options: parts.slice(1, 11) };
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Hours and minutes from "9am", "9:30pm", "17:00". */
function clockOf(w: string): { h: number; m: number } | null {
	const t = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(w);
	if (!t) return null;
	let h = Number(t[1]);
	const m = Number(t[2] ?? 0);
	const ap = t[3]?.toLowerCase();
	if (ap === 'pm' && h < 12) h += 12;
	if (ap === 'am' && h === 12) h = 0;
	if (!ap && !t[2]) return null;
	if (h > 23 || m > 59) return null;
	return { h, m };
}

/**
 * `/remind me <when> <words>`: when and what, or null. Understands "in 20 minutes", "in 2 hours",
 * "in 3 days", "tomorrow [9am]", "at 5pm", a weekday ("sunday [8am]"). Times are the church clock,
 * worked out by the caller's `zoneOffsetMin` (minutes the church is behind UTC at `now`).
 */
export function parseRemind(
	args: string,
	now: Date,
	zoneOffsetMin = 300
): { at: Date; words: string } | null {
	const w = args.replace(/^me\s+/i, '').trim();
	const toks = w.split(/\s+/);
	const local = new Date(now.getTime() - zoneOffsetMin * 60_000);
	const fromLocal = (d: Date) => new Date(d.getTime() + zoneOffsetMin * 60_000);
	let at: Date | null = null;
	let used = 0;
	const rel = /^in$/i.test(toks[0] ?? '') ? /^(\d{1,3})$/.exec(toks[1] ?? '') : null;
	if (rel) {
		const n = Number(rel[1]);
		const unit = (toks[2] ?? '').toLowerCase();
		const mins = /^min/.test(unit) ? n : /^h/.test(unit) ? n * 60 : /^d/.test(unit) ? n * 1440 : 0;
		if (mins) {
			at = new Date(now.getTime() + mins * 60_000);
			used = 3;
		}
	} else {
		const first = (toks[0] ?? '').toLowerCase();
		const day = first === 'tomorrow' ? -1 : DAYS.indexOf(first);
		if (first === 'at' || day !== -1 || first === 'tomorrow') {
			const base = new Date(local);
			base.setUTCSeconds(0, 0);
			if (first === 'tomorrow') base.setUTCDate(base.getUTCDate() + 1);
			else if (day >= 0) {
				const ahead = (day - base.getUTCDay() + 7) % 7 || 7;
				base.setUTCDate(base.getUTCDate() + ahead);
			}
			used = 1;
			const c = clockOf(toks[1] ?? '');
			if (c) {
				base.setUTCHours(c.h, c.m);
				used = 2;
			} else if (first === 'at') return null;
			else base.setUTCHours(9, 0);
			if (first === 'at' && base <= local) base.setUTCDate(base.getUTCDate() + 1);
			at = fromLocal(base);
		}
	}
	const words = toks.slice(used).join(' ').trim();
	if (!at || !words || at.getTime() <= now.getTime()) return null;
	if (at.getTime() - now.getTime() > 60 * 864e5) return null;
	return { at, words: words.slice(0, 200) };
}

// ---------- group mentions (section 7) ----------

/**
 * The groups a message may @mention, each worked out at send time from the Training tab and mirror.
 * `@room` (everyone who can read this room) pings only when the writer is a leader (`chat.oversee`);
 * typed by anyone else it is plain words. `@leaders` is open to everyone.
 */
export const GROUP_MENTIONS = [
	'camera',
	'sound',
	'stream',
	'propresenter',
	'photo',
	'video',
	'this-sunday-crew',
	'leaders',
	'room'
] as const;
export type GroupMention = (typeof GROUP_MENTIONS)[number];

/** The groups named in a message (`@camera`), each once. */
export function groupMentions(body: string): GroupMention[] {
	const out = new Set<GroupMention>();
	for (const m of body.matchAll(/(^|[\s(])@([a-z-]{4,20})\b/gi)) {
		const g = m[2].toLowerCase() as GroupMention;
		if ((GROUP_MENTIONS as readonly string[]).includes(g)) out.add(g);
	}
	return [...out];
}
/** The Training tab column for a job group, or null for the two people groups. */
export const groupJob = (g: GroupMention): JobRoomKey | null =>
	g === 'propresenter'
		? 'pro'
		: g === 'this-sunday-crew' || g === 'leaders' || g === 'room'
			? null
			: (g as JobRoomKey);

// ---------- room rules (section 4) ----------

/** Slow mode choices, in seconds between one person's messages. 0 is off. */
export const SLOW_STEPS = [0, 30, 60, 300, 900] as const;
export const slowWords = (s: number) =>
	s === 0 ? 'Off' : s < 60 ? `${s} seconds` : s < 3600 ? `${s / 60} minutes` : `${s / 3600} hours`;

export interface RoomRules {
	slow: number;
	leadersOnly: boolean;
	frozen: boolean;
}
export const NO_RULES: RoomRules = { slow: 0, leadersOnly: false, frozen: false };

// ---------- bookmarks ----------

export const MAX_BOOKMARKS = 8;
export const BOOKMARK_LABEL_MAX = 40;

/** A room bookmark: a short label and a hub path or an https link. */
export function cleanBookmark(
	label: unknown,
	href: unknown
): { ok: true; label: string; href: string } | { ok: false; message: string } {
	const l = cleanLine(label).slice(0, BOOKMARK_LABEL_MAX);
	if (!l) return { ok: false, message: 'Give the link a short name.' };
	const h = typeof href === 'string' ? href.trim() : '';
	const okHref =
		!!cleanPath(h) ||
		// eslint-disable-next-line no-control-regex
		(/^https:\/\/[^\s\u0000-\u001f]{3,400}$/i.test(h) && !/^https:\/\/[^/]*@/i.test(h));
	if (!okHref) return { ok: false, message: 'Use a hub page (starting with /) or an https link.' };
	return { ok: true, label: l, href: h };
}

// ---------- incoming webhooks ----------

export const MAX_HOOKS_PER_ROOM = 3;
/** Lines one webhook may post in an hour. */
export const HOOK_PER_HOUR = 30;
export const isHookId = (v: unknown): v is string =>
	typeof v === 'string' && /^h_[a-f0-9]{16}$/.test(v);
/** The secret part of a webhook link: 40 hex characters, shown once. */
export const isHookToken = (v: unknown): v is string =>
	typeof v === 'string' && /^[a-f0-9]{40}$/.test(v);

// ---------- workflows ----------

export const WORKFLOW_TRIGGERS = [
	{ key: 'weekly', label: 'Every week, on a day and time' },
	{ key: 'team-join', label: 'Someone joins a team' },
	{ key: 'line', label: 'The hub posts a kind of line' }
] as const;
export type WorkflowTrigger = (typeof WORKFLOW_TRIGGERS)[number]['key'];
export const WORKFLOW_ACTIONS = [
	{ key: 'post', label: 'Post a line in the room' },
	{ key: 'checklist', label: 'Post a checklist reminder in the room' }
] as const;
export type WorkflowAction = (typeof WORKFLOW_ACTIONS)[number]['key'];
export const MAX_WORKFLOWS = 20;
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface WorkflowInput {
	room: string;
	trigger: WorkflowTrigger;
	/** weekly: "<day 0-6>@HH:MM"; team-join: a team id; line: a line kind. */
	when: string;
	action: WorkflowAction;
	/** The words posted (post), or a job (checklist). */
	words: string;
}

export function cleanWorkflow(
	raw: Record<string, unknown>
): { ok: true; w: WorkflowInput } | { ok: false; message: string } {
	const trigger = String(raw.trigger ?? '') as WorkflowTrigger;
	const action = String(raw.action ?? '') as WorkflowAction;
	if (!WORKFLOW_TRIGGERS.some((t) => t.key === trigger))
		return { ok: false, message: 'Choose what starts it.' };
	if (!WORKFLOW_ACTIONS.some((a) => a.key === action))
		return { ok: false, message: 'Choose what it does.' };
	let when = String(raw.when ?? '').trim();
	if (trigger === 'weekly') {
		const m = /^([0-6])@([01]\d|2[0-3]):([0-5]\d)$/.exec(when);
		if (!m) return { ok: false, message: 'Choose a day and a time.' };
	} else if (trigger === 'team-join') {
		if (!['av', 'creative', 'worship'].includes(when))
			return { ok: false, message: 'Choose a team.' };
	} else if (!isLineKind(when) || when === 'workflow')
		return { ok: false, message: 'Choose a kind of line.' };
	const words =
		action === 'checklist'
			? JOB_ROOMS.some((j) => j.key === raw.words)
				? String(raw.words)
				: ''
			: cleanLine(raw.words);
	if (!words)
		return {
			ok: false,
			message: action === 'checklist' ? 'Choose a job.' : 'Write the words to post.'
		};
	when = when.slice(0, 40);
	return { ok: true, w: { room: String(raw.room ?? ''), trigger, when, action, words } };
}

/** Words for a stored workflow, for the list. */
export function workflowWords(w: Pick<WorkflowInput, 'trigger' | 'when' | 'action' | 'words'>) {
	const start =
		w.trigger === 'weekly'
			? `Every ${WEEKDAYS[Number(w.when[0])]} at ${w.when.slice(2)}`
			: w.trigger === 'team-join'
				? `When someone joins ${isTeamId(w.when) ? TEAM_LABELS[w.when] : w.when}`
				: `When the hub posts: ${LINE_KINDS.find((k) => k.kind === w.when)?.label ?? w.when}`;
	const does =
		w.action === 'checklist'
			? `remind about the ${jobName(w.words)} checklist`
			: `post "${w.words}"`;
	return `${start}, ${does}.`;
}

/** The weekly key a workflow runs under at `local` (church time), or null when not due. */
export function weeklyDue(when: string, local: { day: number; hhmm: string; date: string }) {
	const m = /^([0-6])@(\d{2}:\d{2})$/.exec(when);
	if (!m || Number(m[1]) !== local.day || local.hhmm < m[2]) return null;
	return local.date;
}

// ---------- scheduled send ----------

export const MAX_SCHEDULED = 20;
/** At most 60 days ahead. */
export const SCHEDULE_MAX_MS = 60 * 864e5;

// ---------- the pack-down handoff ----------

export const HANDOFF_FIELDS = [
	{ key: 'left', label: 'Left on' },
	{ key: 'away', label: 'Put away' },
	{ key: 'broken', label: 'Still broken' }
] as const;

export function handoffBody(v: Record<string, unknown>): string {
	const lines = HANDOFF_FIELDS.map((f) => {
		const t = cleanLine(v[f.key]).slice(0, 200);
		return t ? `${f.label}: ${t}` : '';
	}).filter(Boolean);
	return lines.length ? `Pack-down note\n${lines.join('\n')}` : '';
}

// ---------- canvas ----------

export const CANVAS_TITLE_MAX = 80;
export const CANVAS_BODY_MAX = 8000;

/** A room's canvas as typed: a title and Markdown, cleaned of control characters, within limits. */
export function cleanCanvas(
	title: unknown,
	body: unknown
): { ok: true; title: string; body: string } | { ok: false; message: string } {
	const t = typeof title === 'string' ? cleanLine(title) : '';
	// eslint-disable-next-line no-control-regex
	const strip = (s: string) =>
		s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
	const b = typeof body === 'string' ? strip(body).trim() : '';
	if (!t) return { ok: false, message: 'Give the canvas a title.' };
	if (t.length > CANVAS_TITLE_MAX)
		return { ok: false, message: `Keep the title to ${CANVAS_TITLE_MAX} characters.` };
	if (!b) return { ok: false, message: 'Write something on the canvas.' };
	if (b.length > CANVAS_BODY_MAX)
		return { ok: false, message: `A canvas holds up to ${CANVAS_BODY_MAX} characters.` };
	return { ok: true, title: t, body: b };
}

// ---------- search filters ----------

export interface ChatFilters {
	from: string;
	room: string;
	hasFile: boolean;
	hasLink: boolean;
	hasPicture: boolean;
	after: string;
	before: string;
	/** `is:saved`: only messages this person saved (bound to their own key by the server). */
	saved: boolean;
	/** A trailing `*` on a word (`mic*`): every word may match as the start of a longer word. */
	prefix: boolean;
}

/** `from:pat in:help-desk has:file has:link has:picture after:2026-12-01 before:2026-12-31 words` */
export function parseFilters(q: string): { words: string; f: ChatFilters } {
	const f: ChatFilters = {
		from: '',
		room: '',
		hasFile: false,
		hasLink: false,
		hasPicture: false,
		after: '',
		before: '',
		saved: false,
		prefix: false
	};
	const words: string[] = [];
	for (const t of q.trim().split(/\s+/)) {
		const m = /^(from|in|has|after|before|on|is):(.+)$/i.exec(t);
		if (!m) {
			// A trailing * is "starts with": the star itself is never part of the match.
			if (/^[^*]+\*$/.test(t)) {
				f.prefix = true;
				words.push(t.slice(0, -1));
			} else if (t) words.push(t);
			continue;
		}
		const [k, v] = [m[1].toLowerCase(), m[2]];
		// Only letters, numbers and a few joiners reach a filter: it is bound as a value, never SQL.
		const person = v.toLowerCase().replace(/^@/, '');
		const room = v.replace(/^#/, '').toLowerCase();
		if (k === 'from' && /^[a-z0-9'-]{1,30}$/.test(person)) f.from = person;
		else if (k === 'in' && /^[a-z0-9:_-]{1,40}$/.test(room)) f.room = room;
		else if (k === 'is' && /^saved$/i.test(v)) f.saved = true;
		else if (k === 'has' && /^files?$/i.test(v)) f.hasFile = true;
		else if (k === 'has' && /^links?$/i.test(v)) f.hasLink = true;
		else if (k === 'has' && /^(pictures?|photos?|images?)$/i.test(v)) f.hasPicture = true;
		else if ((k === 'after' || k === 'before' || k === 'on') && isDay(v)) {
			if (k === 'on') {
				f.after = v;
				f.before = v;
			} else f[k] = v;
		} else words.push(t);
	}
	return { words: words.join(' '), f };
}

/** A real calendar day, `2026-12-01`. */
export function isDay(v: unknown): v is string {
	if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
	const d = new Date(`${v}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Whether any filter was typed. */
export const hasChatFilters = (f: ChatFilters): boolean =>
	!!(f.from || f.room || f.hasFile || f.hasLink || f.hasPicture || f.after || f.before || f.saved);

export interface FilterChip {
	/** The words a chip says. */
	label: string;
	/** The filter in the form it is typed, so a chip can take itself off. */
	token: string;
}

/** The filters as chips: what each says, and how it is typed. */
export function filterChips(f: ChatFilters): FilterChip[] {
	const out: FilterChip[] = [];
	if (f.from) out.push({ label: `From ${f.from}`, token: `from:${f.from}` });
	if (f.room)
		out.push({
			label: f.room.includes(':') ? 'In this room' : `In ${f.room}`,
			token: `in:${f.room}`
		});
	if (f.hasFile) out.push({ label: 'Has a file', token: 'has:file' });
	if (f.hasPicture) out.push({ label: 'Has a picture', token: 'has:picture' });
	if (f.hasLink) out.push({ label: 'Has a link', token: 'has:link' });
	if (f.saved) out.push({ label: 'Saved by you', token: 'is:saved' });
	if (f.after && f.after === f.before) out.push({ label: `On ${f.after}`, token: `on:${f.after}` });
	else {
		if (f.after) out.push({ label: `After ${f.after}`, token: `after:${f.after}` });
		if (f.before) out.push({ label: `Before ${f.before}`, token: `before:${f.before}` });
	}
	return out;
}

/** The query as typed, without one chip's filter. */
export function withoutFilter(q: string, token: string): string {
	const { words, f } = parseFilters(q);
	const keep = filterChips(f)
		.map((c) => c.token)
		.filter((t) => t !== token && !(token.startsWith('on:') && t.startsWith('on:')));
	// Taking an "on:" chip off must drop both ends of the day.
	return [words, ...keep].filter(Boolean).join(' ');
}

// ---------- meet someone ----------

/** Pair people from different teams, each once, in a fixed order from the month (no randomness). */
export function pairUp(
	people: readonly { key: string; team: string }[],
	month: string
): [string, string][] {
	const seed = [...month].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
	const order = [...people].sort((a, b) => {
		const h = (s: string) => [...s].reduce((n, c) => (n * 33 + c.charCodeAt(0) + seed) >>> 0, 5381);
		return h(a.key) - h(b.key) || a.key.localeCompare(b.key);
	});
	const left = [...order];
	const out: [string, string][] = [];
	while (left.length > 1) {
		const a = left.shift()!;
		const i = left.findIndex((p) => p.team !== a.team);
		if (i === -1) continue;
		const [b] = left.splice(i, 1);
		out.push([a.key, b.key]);
	}
	return out;
}
