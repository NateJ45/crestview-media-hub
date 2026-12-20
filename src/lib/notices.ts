// The notification centre's pure parts, shared by the server (for-you.ts), the bell and the
// inbox: what each kind is (group, priority, icon, colour key, word), the one deep-link
// builder, and the counting and grouping rules. No bindings. docs/DESIGN.md "Notifications".

export type ForYouKind =
	| 'ask'
	| 'offer'
	// Cover, settled: a job you said you can't do is filled; an ask to you was filled by
	// someone else. In the hub only, never pushed or emailed.
	| 'covered'
	| 'ask-closed'
	| 'confirm'
	| 'sunday'
	| 'service'
	| 'shoot'
	// A step of the lead-up to a shoot you hold a spot on (docs/SHOOT-DAY-PLAN.md part 7): a few
	// days out, how to prepare, time to go, back up, upload, bring the kit back. Pushed with the
	// shoot's own title, time and place; your own switch turns it off.
	| 'shoot-reminder'
	// A seat on the worship band in the next week the person has not answered (band-mail.ts): the Friday
	// pull makes it once. Pushed with fixed words that carry only the place, never a name.
	| 'band-seat'
	// A worship leader's "needs you": a band seat someone can't make and nobody has covered yet
	// (for-you.ts). Pushed with fixed words that carry only the day, never a name.
	| 'band-cover'
	// Video review: comments on, or a leader's answer to, a version you added. Hub only, never pushed.
	| 'review'
	// The events rota: a new event on your team with a place open, or a place a lead gave you.
	| 'event'
	// Managers (events.manage): an event of theirs in the next two weeks still short of crew.
	| 'event-crew'
	| 'checkin'
	| 'training'
	| 'news'
	// A news post a leader sent to the team with "Email and push this to the team" (news-send.ts), for
	// three days after the send. Pushed as "Team news" plus the post's title, nothing else; a post
	// sent hub-only stays plain `news`, never pushed.
	| 'news-push'
	| 'meeting'
	| 'signedoff'
	| 'course'
	// The game layer: a level or badge not yet shown.
	| 'level'
	| 'badge'
	// The one offer to set up a passkey.
	| 'passkey'
	// A coordinator's thanks, and your own part of last Sunday.
	| 'thanks'
	// Something a leader gave you to learn (Assigned learning). Hub only, never pushed.
	| 'assigned'
	| 'recap'
	// Coordinators only.
	| 'cant'
	| 'open-jobs'
	| 'enquiry'
	// A new band or choir sign-up, for the worship leaders (band.enquiries). Not a coordinator mark.
	| 'band-signup'
	| 'email-failed'
	| 'signoff'
	| 'open-offer'
	| 'open-ask'
	// Swaps (docs/REFERENCE.md "Swaps"): asked of you, open to you, news of yours, waiting on a coordinator.
	| 'swap-ask'
	| 'swap-open'
	| 'swap-news'
	| 'swap-approve'
	| 'fault'
	// The reporter's own fault was marked Fixed: a heads-up, in the hub only, never pushed.
	| 'fault-fixed'
	// A media request you sent was delivered: hub only, never pushed.
	| 'request-delivered'
	// A leader gave you a media request ("Given to me" on /my/requests): hub only, never pushed.
	| 'request-given'
	// A leader asked you to take a spot on a shoot (Yes or No), and the answer back to the leader
	// who asked (shoot-asks.ts). Hub only, never pushed.
	| 'shoot-ask'
	| 'shoot-ask-news'
	// Borrowed kit is past its due day: a calm heads-up to the borrower, hub only, never pushed.
	| 'kit-due'
	| 'worship-order'
	// The order of a service you are on changed after it was shown (order-alerts.ts). A late one
	// asks for "Seen it". Pushed with the day and how many of each change, never an item or a name.
	| 'order-change'
	| 'music-sent'
	// Youth approvers (social.youth.approve, youth switch on): a youth post waiting for a check,
	// or a posted one that picks someone no longer on the OK-to-post list. Never pushed.
	| 'youth-check'
	// Team chat: someone wrote @your-first-name in a room you can read. Pushed with fixed words
	// that name nobody ("You were mentioned in AV", push-rules.ts).
	| 'chat-mention'
	// Build B (docs/REFERENCE.md "Team chat"): a reply to your message, new direct messages, new
	// messages in a room set to All or Highlights, a leader's announcement, and a weekly digest.
	// Words name the place only. Delivery honours the person's level and mute (chat-notify.ts).
	| 'chat-reply'
	| 'chat-dm'
	| 'chat-room'
	| 'chat-announcement'
	| 'chat-digest'
	// Leaders only (chat.moderate): a report on a message waiting for a decision.
	| 'chat-report';

export type NoticeGroup = 'schedule' | 'requests' | 'updates' | 'meetings';
/** Needs an answer / heads up / FYI. */
export type NoticePriority = 'answer' | 'heads' | 'fyi';

export const GROUPS: { id: NoticeGroup; label: string; hint: string }[] = [
	{ id: 'schedule', label: 'Schedule', hint: 'Your Sundays changing' },
	{ id: 'requests', label: 'Requests', hint: 'Cover asks and swaps' },
	{ id: 'updates', label: 'Updates', hint: 'News from the leaders' },
	{ id: 'meetings', label: 'Meetings', hint: 'Meetings wanting an answer' }
];

export const PRIORITY_WORDS: Record<NoticePriority, string> = {
	answer: 'Needs an answer',
	heads: 'Heads up',
	fyi: 'For your information'
};

/** Colour keys: token stems in app.css (--<tone> and --<tone>bg). Never red, never "ok". */
export type NoticeTone = 'acc' | 'warn' | 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

export type NoticeIcon =
	| 'team'
	| 'check'
	| 'calendar'
	| 'plus'
	| 'camera'
	| 'edit'
	| 'route'
	| 'mail'
	| 'clock'
	| 'medal'
	| 'book'
	| 'user'
	| 'alert'
	| 'chat';

export interface KindMeta {
	group: NoticeGroup;
	priority: NoticePriority;
	icon: NoticeIcon;
	tone: NoticeTone;
	/** Said beside the icon, so colour is never the only signal. */
	word: string;
	/** May be hidden by turning its group off. Never true for things that need an answer. */
	mutable: boolean;
	/** Shown with a "Coordinators" mark. */
	coordinator?: boolean;
	/**
	 * May be sent to a phone (push-rules.ts). Only things that need the person: asks, a change
	 * to their own jobs, a meeting answer, and a coordinator item that is stopping someone.
	 */
	push: boolean;
}

/** The one icon and colour map for notification kinds. */
export const KIND_META: Record<ForYouKind, KindMeta> = {
	ask: meta('requests', 'answer', 'team', 'warn', 'Cover', true),
	offer: meta('requests', 'heads', 'check', 'acc', 'Your offer'),
	// Good news with nothing to do: FYI, so neither is ever in the badge, and never pushed.
	covered: meta('schedule', 'fyi', 'check', 'acc', 'Covered'),
	'ask-closed': meta('requests', 'fyi', 'check', 'acc', 'Cover'),
	confirm: meta('schedule', 'answer', 'calendar', 'acc', 'Your Sunday', true),
	sunday: meta('schedule', 'heads', 'calendar', 'pp', 'Change', true),
	service: meta('schedule', 'fyi', 'plus', 'pp', 'New Sundays'),
	shoot: meta('requests', 'heads', 'camera', 'photo', 'Shoot'),
	// A heads-up that goes to a phone (a calm one: it is the person's own shoot, never "late").
	'shoot-reminder': meta('schedule', 'heads', 'camera', 'photo', 'Shoot reminder', true),
	'band-seat': meta('schedule', 'answer', 'calendar', 'acc', 'Band seat', true),
	'band-cover': meta('requests', 'answer', 'user', 'warn', 'Band cover', true),
	review: meta('updates', 'heads', 'camera', 'video', 'Video review'),
	event: meta('schedule', 'heads', 'calendar', 'acc', 'Event'),
	// Not a coordinator mark: team leads manage events too. In the hub only, never pushed.
	'event-crew': meta('requests', 'heads', 'team', 'warn', 'Event crew'),
	checkin: meta('requests', 'answer', 'edit', 'cam', 'Check-in', true),
	training: meta('requests', 'answer', 'route', 'cam', 'Training form', true),
	news: meta('updates', 'heads', 'mail', 'sound', 'News'),
	'news-push': meta('updates', 'heads', 'mail', 'sound', 'News', true),
	meeting: meta('meetings', 'answer', 'clock', 'stream', 'Meeting', true),
	signedoff: meta('updates', 'heads', 'medal', 'video', 'Sign-off'),
	course: meta('updates', 'fyi', 'book', 'video', 'Course'),
	level: meta('updates', 'fyi', 'medal', 'acc', 'Level up'),
	badge: meta('updates', 'fyi', 'medal', 'acc', 'New badge'),
	passkey: meta('updates', 'fyi', 'user', 'acc', 'Sign in'),
	thanks: meta('updates', 'heads', 'medal', 'video', 'Thanks'),
	assigned: meta('updates', 'heads', 'route', 'video', 'Given to you'),
	recap: meta('updates', 'fyi', 'calendar', 'acc', 'Your Sunday'),
	cant: coord('requests', 'answer', 'user', 'warn', 'Needs cover', true),
	'open-jobs': coord('schedule', 'heads', 'calendar', 'warn', 'Open jobs'),
	enquiry: coord('requests', 'answer', 'user', 'sound', 'Enquiry'),
	'band-signup': meta('requests', 'answer', 'user', 'pp', 'Sign-up'),
	'email-failed': coord('requests', 'answer', 'alert', 'warn', 'Email not sent', true),
	signoff: coord('requests', 'answer', 'route', 'cam', 'Sign-off due'),
	'open-offer': coord('requests', 'answer', 'plus', 'acc', 'Offer'),
	'open-ask': coord('requests', 'fyi', 'clock', 'acc', 'Waiting'),
	'swap-ask': meta('requests', 'answer', 'team', 'pp', 'Swap'),
	'swap-open': meta('requests', 'heads', 'team', 'pp', 'Swap offered'),
	'swap-news': meta('requests', 'heads', 'check', 'pp', 'Your swap'),
	'swap-approve': coord('requests', 'answer', 'team', 'pp', 'Swap to approve'),
	fault: coord('requests', 'answer', 'alert', 'warn', 'Fault', true),
	'fault-fixed': meta('updates', 'heads', 'check', 'acc', 'Fault fixed'),
	'request-delivered': meta('updates', 'heads', 'check', 'acc', 'Request done'),
	'request-given': meta('requests', 'heads', 'mail', 'photo', 'Given to you'),
	'shoot-ask': meta('requests', 'answer', 'camera', 'photo', 'Shoot ask'),
	'shoot-ask-news': meta('requests', 'heads', 'camera', 'photo', 'Shoot answer'),
	'kit-due': meta('updates', 'heads', 'clock', 'acc', 'Kit due back'),
	// The coming day's order has not come in or did not read well (worship-watch.ts): a
	// heads-up, in the hub only, never pushed.
	'worship-order': coord('requests', 'heads', 'book', 'pp', 'Order of worship'),
	'order-change': meta('schedule', 'heads', 'edit', 'pp', 'Order changed', true),
	// Only beside the email a worship leader sent (music-sends.ts): adding a file tells nobody.
	'music-sent': meta('schedule', 'heads', 'book', 'pp', 'Music', true),
	// Not a coordinator mark: most youth approvers are not coordinators. In the hub only.
	'youth-check': meta('requests', 'answer', 'check', 'photo', 'Youth check'),
	// Someone asked for you by name: it needs the person, so it may go to a phone (fixed words).
	'chat-mention': meta('requests', 'answer', 'chat', 'acc', 'Mention', true),
	'chat-reply': meta('requests', 'answer', 'chat', 'acc', 'Reply', true),
	'chat-dm': meta('requests', 'answer', 'chat', 'acc', 'Direct message', true),
	// A room the person set to All or Highlights: one item per room, pushed with place-only words.
	'chat-room': meta('requests', 'answer', 'chat', 'acc', 'New in chat', true),
	'chat-announcement': meta('updates', 'answer', 'chat', 'sound', 'Announcement', true),
	// A Monday look at the week in the rooms the person follows: counts only, hub only.
	'chat-digest': meta('updates', 'fyi', 'chat', 'acc', 'Chat this week'),
	// Reports are for leaders and never pushed or emailed (the decision stays in the hub).
	'chat-report': meta('requests', 'answer', 'alert', 'warn', 'Chat report')
};

function meta(
	group: NoticeGroup,
	priority: NoticePriority,
	icon: NoticeIcon,
	tone: NoticeTone,
	word: string,
	push = false
): KindMeta {
	return { group, priority, icon, tone, word, mutable: priority !== 'answer', push };
}
function coord(...a: Parameters<typeof meta>): KindMeta {
	return { ...meta(...a), coordinator: true };
}

/** A kind this build does not know yet still draws (calm, in Updates). */
export function kindMeta(kind: string): KindMeta {
	return (
		(KIND_META as Record<string, KindMeta>)[kind] ??
		meta('updates', 'heads', 'mail', 'acc', 'Notice')
	);
}

/** One tap that settles it, through an action that already exists. */
export type NoticeAction =
	| { type: 'confirm'; serviceId: string }
	| { type: 'cover'; requestId: string }
	| { type: 'shoot-ask'; askId: string }
	| { type: 'order-seen'; date: string; alertId: number; change: number }
	| { type: 'swap'; swapId: string }
	| { type: 'rsvp'; meeting: string; answer: 'yes' | 'no' | null };

export interface NoticeItem {
	kind: ForYouKind;
	/** Stable for one thing ("ask:<id>"). */
	key: string;
	/** ISO time it happened ('' when the thing has no time of its own). */
	at: string;
	title: string;
	detail: string;
	/** The page where it is settled or read. */
	href: string;
	unread: boolean;
	priority: NoticePriority;
	action?: NoticeAction;
	/** More for the detail pane, one line each. */
	lines?: string[];
	/** Words safe for a phone, when the detail is not (push-rules.ts). */
	phone?: string;
	/** The day the thing is about, in words, shown instead of when it was posted. */
	when?: string;
	/** Whose work it is, so a workspace can list its own first. Absent: everyone's. */
	team?: NoticeTeam;
}

export type NoticeTeam = 'av' | 'creative' | 'worship';

/** Kinds that are one team's by nature. Slot-based kinds say their own team. */
export const KIND_TEAM: Partial<Record<ForYouKind, NoticeTeam>> = {
	shoot: 'creative',
	'shoot-reminder': 'creative',
	'shoot-ask': 'creative',
	'shoot-ask-news': 'creative',
	'request-given': 'creative',
	'band-seat': 'worship',
	'band-cover': 'worship',
	'music-sent': 'worship',
	review: 'creative',
	'kit-due': 'creative',
	fault: 'av',
	'fault-fixed': 'av',
	'worship-order': 'av'
};

/** 0 this workspace's, 1 everyone's, 2 the other team's. No workspace: all alike. */
const teamRank = (i: NoticeItem, team?: NoticeTeam) =>
	!team ? 0 : i.team === team ? 0 : i.team ? 2 : 1;

// ---------- links ----------

/** The page the inbox lives on. */
export const INBOX_PATH = '/my/for-you';

/**
 * The one canonical deep link to a notification: the inbox with that item open. Emails (later)
 * use it for "View in the hub"; pass the hub's public origin for a full address.
 */
export function noticeLink(key: string, origin = ''): string {
	return `${origin}${INBOX_PATH}?item=${encodeURIComponent(key)}`;
}

/** The item's own page, marked as reached from a notification. */
export function withFrom(href: string): string {
	if (!href.startsWith('/')) return href;
	const [path, hash] = href.split('#', 2);
	const joined = `${path}${path.includes('?') ? '&' : '?'}from=notice`;
	return hash === undefined ? joined : `${joined}#${hash}`;
}

// ---------- counting and grouping ----------

/** The badge: everything that needs an answer, plus unread heads-ups. Never FYI. */
export function badgeFor(items: readonly Pick<NoticeItem, 'priority' | 'unread'>[]): number {
	return items.filter((i) => i.priority === 'answer' || (i.priority === 'heads' && i.unread))
		.length;
}

const RANK: Record<NoticePriority, number> = { answer: 0, heads: 1, fyi: 2 };

/** Among things that need an answer, the ones a Sunday hangs on come first. */
const URGENT: readonly ForYouKind[] = [
	'ask',
	'swap-ask',
	'order-change',
	'confirm',
	'cant',
	'band-cover',
	'swap-approve',
	'email-failed',
	'enquiry',
	'band-signup',
	'open-offer',
	'signoff'
];
const urgency = (i: NoticeItem) => {
	const at = i.priority === 'answer' ? URGENT.indexOf(i.kind) : -1;
	return at < 0 ? URGENT.length : at;
};

/** Needs an answer first, then the workspace's own team, then newest. Order only. */
export function sortForBell<T extends NoticeItem>(items: readonly T[], team?: NoticeTeam): T[] {
	return [...items].sort(
		(a, b) =>
			RANK[a.priority] - RANK[b.priority] ||
			urgency(a) - urgency(b) ||
			teamRank(a, team) - teamRank(b, team) ||
			b.at.localeCompare(a.at) ||
			a.key.localeCompare(b.key)
	);
}

/** What the bell opens with: whatever needs an answer, and whatever is unread. */
export function bellItems<T extends NoticeItem>(items: readonly T[], max = 20): T[] {
	return sortForBell(items.filter((i) => i.priority === 'answer' || i.unread)).slice(0, max);
}

export function byPriority<T extends NoticeItem>(
	items: readonly T[]
): { priority: NoticePriority; label: string; items: T[] }[] {
	return (['answer', 'heads', 'fyi'] as const)
		.map((priority) => ({
			priority,
			label: PRIORITY_WORDS[priority],
			items: items.filter((i) => i.priority === priority)
		}))
		.filter((g) => g.items.length > 0);
}

export type InboxFilter = 'all' | 'answer' | NoticeGroup;

export const FILTERS: { id: InboxFilter; label: string }[] = [
	{ id: 'all', label: 'All' },
	{ id: 'answer', label: 'Needs an answer' },
	...GROUPS
];

export const isFilter = (v: unknown): v is InboxFilter => FILTERS.some((f) => f.id === v);

export function inFilter(i: Pick<NoticeItem, 'kind' | 'priority'>, f: InboxFilter): boolean {
	if (f === 'all') return true;
	if (f === 'answer') return i.priority === 'answer';
	return kindMeta(i.kind).group === f;
}

/** "Fri, Nov 27" in the church's time zone, '' for an item with no time. */
export function noticeWhen(iso: string): string {
	const t = Date.parse(iso);
	if (!iso || Number.isNaN(t)) return '';
	return new Date(t).toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone: 'America/New_York'
	});
}

// ---------- settings ----------

export interface GroupPref {
	/** Show the group's quieter items in the hub (things needing an answer always show). */
	hub: boolean;
	/** "Also email me": stored only. Emails are not switched on. */
	email: boolean;
	/** "Push to this phone", for the kinds that declare `push` (once push is switched on). */
	push: boolean;
}
export type NoticePrefs = Record<NoticeGroup, GroupPref>;

export const defaultPrefs = (): NoticePrefs =>
	Object.fromEntries(
		GROUPS.map((g) => [g.id, { hub: true, email: false, push: true }])
	) as NoticePrefs;

/** The groups with something that can be pushed at all. */
export const groupCanPush = (g: NoticeGroup): boolean =>
	Object.values(KIND_META).some((m) => m.group === g && m.push);

export function shownWith(prefs: NoticePrefs, i: Pick<NoticeItem, 'kind' | 'priority'>): boolean {
	// An item may be calmer than its kind (a meeting already answered): then it can be muted.
	if (i.priority === 'answer') return true;
	return prefs[kindMeta(i.kind).group].hub;
}
