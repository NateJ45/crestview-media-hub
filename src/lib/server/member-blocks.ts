// What is inside each member email (docs/DESIGN.md "Emails"): the senders and the leaders' test
// samples both draw from here, so a test looks like the real one. Pure: dates, jobs and words come
// in. Each email gives its detail, one button or two, and one plain line of thanks. Names nobody
// but the reader (and a first Sunday's buddy, by first name).
import { jobName, serviceName } from '#lib/catalog.js';
import type { FieldCardJob } from '#lib/field-cards.js';
import { EVE_REMINDERS, arriveByOf } from '#lib/home/shoot-day.js';
import type { ShootLearning } from '#lib/shoot-learning.js';
import { parseShotList, shotShows } from '#lib/shot-list.js';
import type { Block, Inline } from '#lib/editor/types.js';
import { parseWiki } from '#lib/editor/markdown.js';
import {
	bullets,
	button,
	caption,
	clock,
	details,
	eventCard,
	linkRows,
	monthDay,
	note,
	para,
	quote,
	sectionTitle,
	shotRows,
	statTiles,
	steps,
	sundayCard,
	type EventCardInput,
	type MailBlock,
	type ShotRowsSection
} from './email-kit.js';
import type { MyJob } from './team-sundays.js';
import { DIGEST_PATH, kitPath, SWAP_PATH, sundayPath, YEAR_PATH } from './hub-paths.js';
import { seeDay, weekdayOf } from './mail-words.js';

export const THANKS = {
	rota: 'Thanks for checking. It helps everyone when people keep an eye on the schedule.',
	ask: 'Thank you for considering it. A quick answer helps either way.',
	covered: 'Thanks for saying early. It made this easy.',
	notNeeded: 'Thanks for letting us know.',
	swap: 'Thanks for sorting it between you.',
	standby: 'Thank you for being the safety net this week.',
	learning: 'It is good to have you learning. Ask all the questions you like.',
	news: 'Thanks for keeping up with the team.',
	academy: 'Every bit you learn makes Sunday easier for everyone.',
	passed: 'Nicely done. That one is yours to keep.',
	meeting: 'It helps to know either way, so please say.',
	fault: 'Thanks for flagging it. It helps the next person.',
	kit: 'Thanks for looking after it.',
	shootOpen: 'No pressure: take it only if it suits you.',
	shootMine: 'Thanks for taking this one. Enjoy it.',
	eventOpen: 'A spare pair of hands makes all the difference.',
	eventMine: 'Thanks for taking a place.',
	welcome: 'We are really glad you are here.',
	first: 'Come as you are. Nobody expects you to know it yet.',
	digest: 'Thanks for being part of the team.',
	cant: 'The sooner it is picked up, the calmer Sunday will be.',
	leaders: 'Thanks for looking after the team.',
	dates: 'Thank you for every one of these.',
	away: 'Thanks. It saves asking you to swap later.',
	band: 'Thanks for serving with the band.',
	choir: 'Thanks for singing with the choir.'
} as const;

const thanks = (s: string) => para(s, { muted: true });
const hub = (origin: string, path: string) => `${origin}${path}`;

/** The reader's jobs on a day as the date card, or a plain line when they have none. */
const day = (date: string, jobs: MyJob[], origin: string): MailBlock =>
	jobs.length ? sundayCard(date, jobs, origin) : para(`You have no job on ${monthDay(date)} now.`);

export function rotaChangeBlocks(i: {
	origin: string;
	date: string;
	jobs: MyJob[];
	changes: string[];
}): MailBlock[] {
	return [
		...i.changes.map((c) => para(c)),
		...(i.jobs.length ? [para('You are now on:')] : []),
		day(i.date, i.jobs, i.origin),
		button(seeDay(i.date), hub(i.origin, sundayPath(i.date))),
		thanks(THANKS.rota)
	];
}

/** A date in a team added in the hub: they were put on it, or it is in two days. */
export function teamPlaceBlocks(i: {
	origin: string;
	date: string;
	jobs: MyJob[];
	soon: boolean;
	/** They said "I'll be there": nothing is asked again. */
	answered: boolean;
}): MailBlock[] {
	return [
		para(i.soon ? 'This is coming up in two days.' : 'A leader has put you on this date.'),
		day(i.date, i.jobs, i.origin),
		...(i.answered
			? [button('See that date', hub(i.origin, sundayPath(i.date)))]
			: [
					para('Please say if you can be there. Either answer is fine.'),
					button('Yes or no', hub(i.origin, sundayPath(i.date)))
				]),
		thanks(i.answered ? THANKS.eventMine : THANKS.ask)
	];
}

export function coverAskBlocks(i: {
	origin: string;
	date: string;
	jobs: MyJob[];
	yes: string;
	no: string;
}): MailBlock[] {
	return [
		para('A leader is asking if you could take this one. Either answer is fine.'),
		...(i.jobs.length ? [sundayCard(i.date, i.jobs, i.origin)] : []),
		button('Yes, I can', i.yes),
		button('No, not this time', i.no, { quiet: true, follows: true }),
		thanks(THANKS.ask)
	];
}

/** The question to somebody a teammate suggested: the facts, who suggested them, and never why. */
export function suggestedAskBlocks(i: {
	by: string;
	rows: [string, string][];
	yes: string;
	no: string;
}): MailBlock[] {
	return [
		para(`${i.by} suggested you for this one. Can you do it? Either answer is fine.`),
		details(i.rows),
		button('Yes, I can', i.yes),
		button('No, not this time', i.no, { quiet: true, follows: true }),
		para('You are only on the schedule if you say yes or a leader puts you on.'),
		thanks(THANKS.ask)
	];
}

/** The job they gave up is settled: somebody has it, or the leaders no longer need it (`notNeeded`). */
export function coveredBlocks(i: {
	origin: string;
	date: string;
	job: string;
	service: string;
	notNeeded?: boolean;
}): MailBlock[] {
	return [
		para(
			i.notNeeded
				? 'This job is not needed on that date now, so nobody has to cover it. There is nothing more to do.'
				: 'Someone has taken your job, so there is nothing more to do.'
		),
		details([
			['Day', monthDay(i.date)],
			['Job', i.job],
			['Service', i.service]
		]),
		button(seeDay(i.date), hub(i.origin, sundayPath(i.date))),
		thanks(i.notNeeded ? THANKS.notNeeded : THANKS.covered)
	];
}

export function swapBlocks(i: {
	origin: string;
	date: string;
	jobs: MyJob[];
	line: string;
}): MailBlock[] {
	return [
		para(i.line),
		...(i.jobs.length ? [sundayCard(i.date, i.jobs, i.origin)] : []),
		button('Open my swaps', hub(i.origin, SWAP_PATH)),
		thanks(THANKS.swap)
	];
}

export function extraBlocks(i: {
	origin: string;
	date: string;
	kind: 'standby' | 'learning';
	line: string;
}): MailBlock[] {
	return [
		para(i.line),
		details([
			['Day', monthDay(i.date)],
			['You are', i.kind === 'standby' ? 'On standby' : 'Learning alongside']
		]),
		button(`Open that ${weekdayOf(i.date)}`, hub(i.origin, sundayPath(i.date))),
		thanks(i.kind === 'standby' ? THANKS.standby : THANKS.learning)
	];
}

/** An inline run as plain text: marks dropped, a web link's address kept after its words. */
function flat(xs: Inline[]): string {
	return xs
		.map((x) => {
			if (x.t === 'text' || x.t === 'code') return x.text;
			if (x.t === 'br') return ' ';
			const inner = flat(x.children);
			if (x.t !== 'link') return inner;
			const web = /^https?:\/\//i.test(x.href);
			return web && inner.trim() !== x.href ? `${inner} (${x.href})` : inner;
		})
		.join('')
		.replace(/\s+/g, ' ')
		.trim();
}

/** A block's words, one line each, for a list item or a box. */
function lines(blocks: Block[]): string[] {
	const out: string[] = [];
	for (const b of blocks) {
		if (b.t === 'p' || b.t === 'heading') out.push(flat(b.children));
		else if (b.t === 'list' || b.t === 'steps')
			for (const item of b.items) out.push(lines(item).join(' '));
		else if (b.t === 'callout' || b.t === 'quote') out.push(lines(b.blocks).join(' '));
	}
	return out.filter(Boolean);
}

/** The most blocks one news email carries; a longer post ends with "Read it in the hub". */
const MAX_NEWS_BLOCKS = 40;

/**
 * A news post's stored Markdown as email blocks: plain paragraphs, lists and boxes, text only (the
 * kit escapes every word; nothing is raw HTML). Pictures, video, tables, code and folds are left
 * for the hub. The leader's words are sent as written.
 */
export function newsBodyBlocks(md: string): MailBlock[] {
	const out: MailBlock[] = [];
	for (const b of parseWiki(md).blocks) {
		if (b.t === 'p') {
			const s = flat(b.children);
			if (s) out.push(para(s));
		} else if (b.t === 'heading') {
			const s = flat(b.children);
			if (s) out.push(sectionTitle(s));
		} else if (b.t === 'list' || b.t === 'steps') {
			const items = b.items.map((item) => lines(item).join(' ')).filter(Boolean);
			if (items.length) out.push(bullets(items));
		} else if (b.t === 'callout') {
			const s = [b.title ?? '', ...lines(b.blocks)].filter(Boolean).join(' ');
			if (s) out.push(note(s));
		} else if (b.t === 'quote') {
			const s = lines(b.blocks).join(' ');
			if (s) out.push(note(s));
		}
		if (out.length >= MAX_NEWS_BLOCKS) break;
	}
	return out;
}

export function newsBlocks(i: { origin: string; path: string; body: MailBlock[] }): MailBlock[] {
	return [...i.body, button('Read it in the hub', hub(i.origin, i.path)), thanks(THANKS.news)];
}

export function academyBlocks(i: {
	origin: string;
	path: string;
	line: string;
	passed?: boolean;
}): MailBlock[] {
	return [
		para(i.line),
		button('Open it', hub(i.origin, i.path)),
		thanks(i.passed ? THANKS.passed : THANKS.academy)
	];
}

export function meetingBlocks(i: {
	origin: string;
	path: string;
	card: EventCardInput;
	note?: string;
}): MailBlock[] {
	return [
		eventCard(i.card),
		...(i.note ? [para(i.note)] : []),
		button('Say if you can come', hub(i.origin, i.path)),
		thanks(THANKS.meeting)
	];
}

export function faultBlocks(i: { origin: string }): MailBlock[] {
	return [
		para('What you reported is marked fixed.'),
		button('See your reports', hub(i.origin, '/my/help')),
		thanks(THANKS.fault)
	];
}

export function kitBlocks(i: {
	origin: string;
	item: string;
	due: string;
	itemId?: string;
}): MailBlock[] {
	return [
		para('When it is back, mark it returned.'),
		details([
			['Item', i.item],
			['Due back', monthDay(i.due)]
		]),
		button('Mark it returned', hub(i.origin, kitPath(i.itemId))),
		thanks(THANKS.kit)
	];
}

/** A shoot or an event with a date: the card, what to do, the way in. */
export function placeBlocks(i: {
	origin: string;
	type: 'shoot' | 'event';
	mine: boolean;
	card: EventCardInput;
}): MailBlock[] {
	const shoot = i.type === 'shoot';
	const act = i.mine
		? shoot
			? 'Open the shoot'
			: 'Open the event'
		: shoot
			? 'See the shoot board'
			: 'See the events';
	return [
		para(
			i.mine
				? 'You are on this one tomorrow.'
				: shoot
					? 'There is a spot free if you would like it.'
					: 'There is a place free if you would like it.'
		),
		eventCard({ ...i.card, mine: i.mine }),
		button(act, hub(i.origin, shoot ? '/my/shoots' : '/my/events')),
		thanks(
			i.mine
				? shoot
					? THANKS.shootMine
					: THANKS.eventMine
				: shoot
					? THANKS.shootOpen
					: THANKS.eventOpen
		)
	];
}

/** The job's part of a shot list, as the email draws it: capitals, headings as written. */
export function shotSections(brief: string, job: FieldCardJob): ShotRowsSection[] {
	const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
	const join = (parts: { text: string }[]) =>
		parts
			.map((p) => p.text.trim())
			.filter(Boolean)
			.join(' ');
	return parseShotList(brief).flatMap((s) => {
		const shots = s.shots.filter((x) => shotShows(x, job));
		return shots.length
			? [
					{
						heading: s.heading ?? '',
						shots: shots.map((x) => ({
							text: cap(join(x.parts.filter((p) => !p.note))),
							note: cap(join(x.parts.filter((p) => p.note)).replace(/^[([]|[)\]]$/g, '')),
							must: x.must
						}))
					}
				]
			: [];
	});
}

/**
 * The day before your own shoot: when and where, your shot list to read or print, the settings
 * off the cheat sheet, what to do tonight, and the Academy pages that fit. Nobody else is named.
 */
export function shootListBlocks(i: {
	origin: string;
	id: string;
	job: FieldCardJob;
	card: EventCardInput;
	end: string | null;
	uploadBy: string | null;
	brief: string;
	/** The field card's own settings, camera words filled in. */
	settings: { set: string; to: string }[];
	/** What to change for this shoot's tricky parts ("Candlelight"), off the same card. */
	tricky: { label: string; settings: { set: string; to: string }[] }[];
	learning: ShootLearning;
}): MailBlock[] {
	const word = jobName(i.job).toLowerCase();
	const sections = shotSections(i.brief, i.job);
	const count = sections.reduce((n, s) => n + s.shots.length, 0);
	const links = (xs: ShootLearning['sheets']) =>
		linkRows(xs.map((x) => ({ ...x, href: hub(i.origin, x.href) })));
	return [
		para(`You are on ${word} for this one tomorrow. Here is everything you need.`),
		eventCard({ ...i.card, mine: true, status: `Arrive by ${clock(arriveByOf(i.card.start))}` }),
		details([
			['Your job', jobName(i.job)],
			...(i.end ? [['Finishes', clock(i.end)] as [string, string]] : []),
			...(i.uploadBy ? [['Pictures in by', monthDay(i.uploadBy)] as [string, string]] : [])
		]),
		button(
			count ? 'Open the list to tick off' : 'Open the shoot',
			hub(i.origin, `/my/shoots?open=${encodeURIComponent(i.id)}`)
		),
		...(count
			? [
					sectionTitle('Your shot list'),
					caption(`${count} ${count === 1 ? 'shot' : 'shots'} for ${word}.`),
					shotRows(sections)
				]
			: []),
		sectionTitle('Cheat sheets'),
		...(i.settings.length
			? [details(i.settings.map((s) => [s.set, s.to] as [string, string]))]
			: []),
		...(i.tricky.length
			? [
					caption('When it gets tricky, change to these.'),
					details(
						i.tricky.map((t) => [
							t.label,
							t.settings.map((s) => [s.set, s.to].filter(Boolean).join(': ')).join('; ')
						])
					)
				]
			: []),
		links(i.learning.sheets),
		sectionTitle('Tonight'),
		bullets([...EVE_REMINDERS]),
		...(i.learning.guides.length
			? [sectionTitle('Brush up in the Academy'), links(i.learning.guides)]
			: []),
		thanks(THANKS.shootMine)
	];
}

export function welcomeBlocks(i: { origin: string; leaders?: string }): MailBlock[] {
	return [
		para('Here is what the first few weeks look like.'),
		steps([
			{ title: 'Sign in', text: 'Use this email address. There is no password to remember.' },
			{ title: 'Look at your first steps', text: 'Short guides for your job, at your own pace.' },
			{ title: 'Come and shadow', text: 'Someone sits with you until you feel ready.' }
		]),
		button('Open My Schedule', hub(i.origin, '/my')),
		subscribeButton(i.origin),
		...(i.leaders ? [para(`Questions? Ask ${i.leaders}.`)] : []),
		thanks(THANKS.welcome)
	];
}

export function firstSundayBlocks(i: {
	origin: string;
	date: string;
	buddy?: string;
}): MailBlock[] {
	return [
		para('The page below says when to arrive and where to go.'),
		details([
			['Day', monthDay(i.date)],
			['With you', i.buddy || 'Someone from the team']
		]),
		button('Read before you come', hub(i.origin, '/my/first-sunday')),
		thanks(THANKS.first)
	];
}

export function digestBlocks(i: {
	origin: string;
	rows: { title: string; line: string }[];
	waiting: string[];
}): MailBlock[] {
	return [
		para('Here is what happened, all in one place.'),
		details(i.rows.map((r) => [r.line || 'Update', r.title])),
		...(i.waiting.length ? [para(`Still here when you have time: ${i.waiting.join(', ')}.`)] : []),
		button('See what is new', hub(i.origin, DIGEST_PATH)),
		thanks(THANKS.digest)
	];
}

/** A person's own note to their leaders ("Email my leader"), in their words, with how to answer. */
export function leaderNoteBlocks(i: {
	origin: string;
	name: string;
	date: string;
	what: string;
	words: string;
	/** Replies go to a linked child's parent or guardian. */
	guardian: boolean;
}): { subject: string; blocks: MailBlock[] } {
	const first = i.name.trim().split(/\s+/)[0];
	return {
		subject: `A note from ${i.name.trim().replace(/\s+/g, ' ').slice(0, 80)} about ${monthDay(i.date)}`,
		blocks: [
			details([
				['Date', monthDay(i.date)],
				['On for', i.what]
			]),
			quote(`From ${first}`, i.words),
			para(
				i.guardian
					? `Reply to this email to answer. It goes to ${first}'s parent or guardian.`
					: `Reply to this email to answer ${first}. It goes straight to them.`
			),
			button('Open this service', hub(i.origin, sundayPath(i.date)))
		]
	};
}

/** Needs you's kinds (`KIND` in admin-queue.ts, the chip on a row) in words a leader reads. */
const WAITING: Record<string, string> = {
	Gap: 'Jobs with nobody',
	Cover: 'Cover to sort out',
	'In turn': 'Jobs being asked in turn',
	Fault: 'Faults reported',
	Enquiry: 'People asking to try',
	'Sign-off': 'Sign-offs ready',
	Swap: 'Swaps to decide',
	Offer: 'Offers to help',
	Learn: 'People asking to learn a job',
	Interest: 'People interested in more',
	Ask: 'Questions for the leaders',
	Report: 'Chat reports',
	'Under 18': 'Under 18s to check',
	Child: 'Linked children to sort out',
	Order: 'Orders of service to check',
	Event: 'Events to fill',
	Shoot: 'Shoots to fill',
	Band: 'Band seats to fill',
	Prep: 'Sunday prep to do',
	Upkeep: 'Upkeep due',
	Request: 'Requests to answer',
	Feedback: 'Feedback to read',
	Document: 'Documents to check',
	Licence: 'Licences to renew',
	Milestone: 'Milestones to thank people for',
	Training: 'Training dates to renew',
	Email: 'Email problems',
	Search: 'Searches that found nothing',
	Guide: 'Guides people looked for',
	Answers: 'Creative forms to read',
	Clip: 'Clips to check',
	Social: 'Posts to check',
	Video: 'Videos to review',
	'Youth post': 'Youth pictures to decide on',
	Rota: 'Schedule check to look at',
	'rota-names': 'Names on the schedule that are not in People',
	'rota-jobs': 'Jobs on the schedule to check',
	'rota-emails': 'Email addresses to check',
	'rota-no-time': 'Special services with no time',
	'rota-specials': 'Special services list to fix'
};
export const waitingWord = (kind: string) =>
	WAITING[kind] ?? kind.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function leadersBlocks(i: {
	origin: string;
	counts: [string, number][];
	month?: string;
	/** An address a leader typed, for someone who may have no sign-in: no way into Needs you. */
	extra?: boolean;
}): MailBlock[] {
	return [
		...(i.counts.length
			? [details(i.counts.map(([kind, n]) => [waitingWord(kind), `${n} waiting`]))]
			: []),
		...(i.month ? [para(i.month)] : []),
		...(i.extra ? [] : [button('Open Needs you', hub(i.origin, '/admin')), thanks(THANKS.leaders)])
	];
}

export const subscribeButton = (origin: string) =>
	button('Subscribe to your Sundays', hub(origin, '/my/calendar'), {
		quiet: true,
		follows: true
	});

export function datesBlocks(i: {
	origin: string;
	month: string;
	dates: { date: string; jobs: string }[];
	/** Offers the calendar page. Never the private feed address: a forwarded email would leak it. */
	subscribe?: boolean;
}): MailBlock[] {
	return [
		...(i.dates.length
			? [
					para('Here is where you are down to serve.'),
					details(i.dates.map((d) => [monthDay(d.date), d.jobs]))
				]
			: [para('The month is ready to print.')]),
		button('See the month to print', hub(i.origin, `/my/schedule/month?month=${i.month}`)),
		...(i.subscribe ? [subscribeButton(i.origin)] : []),
		thanks(THANKS.dates)
	];
}

export function awayBlocks(i: { origin: string }): MailBlock[] {
	return [
		para(
			'Press the days you are away on the month on My Schedule, and the leaders see them when they plan the schedule.'
		),
		button('Add away dates', hub(i.origin, '/my')),
		thanks(THANKS.away)
	];
}

export function yearBlocks(i: {
	origin: string;
	year: string;
	/** Days served before today, as "Your year" counts them; 0 when the first one is today. */
	served: number;
	/** One of them was not a Sunday. */
	otherDays?: boolean;
}): MailBlock[] {
	const one = i.served === 1;
	const what = i.otherDays ? (one ? 'day' : 'days') : one ? 'Sunday' : 'Sundays';
	return [
		...(i.served
			? [
					statTiles([
						{ value: String(i.served), label: `${what} served`, sub: `so far in ${i.year}` }
					]),
					para(
						one
							? 'It helped people take part, in the room and at home. Thank you.'
							: 'Every one of them helped people take part, in the room and at home. Thank you.'
					)
				]
			: [para('You are serving today. Thank you for being part of the team this year.')]),
		button('See your year', hub(i.origin, YEAR_PATH))
	];
}

/** One band seat as an email draws it: facts about the reader's own seat and the set, nothing else. */
export interface BandSeatMail {
	date: string;
	service: string;
	position: string;
	callTime: string;
	rehearsal: string;
	/** The set in order; `key` is the reader's own key when they gave one, else the song's. */
	songs: { title: string; key: string }[];
	/** The service's order from the hub (titles, a key on songs): absent when none is shared. */
	order?: { title: string; key: string }[];
	/** The week's Spotify playlist link for this service ('' or absent = none). */
	playlist?: string;
	/** The others on this service, first name and position, e.g. "Sam (Keys)". */
	with: string[];
	confirmed: boolean;
}

function bandSeatBlocks(seats: BandSeatMail[]): MailBlock[] {
	return seats.flatMap((s) => [
		sectionTitle(`${monthDay(s.date)}, ${serviceName(s.service, s.date)}`),
		details([
			['Your seat', s.position],
			['Call time', s.callTime || 'To be confirmed'],
			...(s.rehearsal ? [['Rehearsal', s.rehearsal] as [string, string]] : []),
			['Your answer', s.confirmed ? "You said you'll be there." : 'Not yet']
		]),
		...(s.songs.length
			? [bullets(s.songs.map((x) => (x.key ? `${x.title}, in ${x.key}` : x.title)))]
			: [para('The setlist is not up yet.', { muted: true })]),
		...(s.order?.length
			? [
					para('The order of service:'),
					bullets(s.order.map((x) => (x.key ? `${x.title}, in ${x.key}` : x.title)))
				]
			: []),
		...(s.playlist ? [button('Open the playlist', s.playlist, { quiet: true })] : []),
		...(s.with.length ? [para(`With you: ${s.with.join(', ')}.`, { muted: true })] : [])
	]);
}

/** The band week: each seat in the next seven days, the call, the rehearsal and the set. */
export function bandWeekBlocks(i: { origin: string; seats: BandSeatMail[] }): MailBlock[] {
	return [
		para(
			i.seats.length === 1
				? 'You have a seat on the band this week.'
				: 'You have seats on the band this week.'
		),
		...bandSeatBlocks(i.seats),
		button('Open my seats', hub(i.origin, '/worship-team/band'), { arrow: true }),
		thanks(THANKS.band)
	];
}

/** The Friday nudge: only seats the person has not answered yet. */
export function bandFridayBlocks(i: { origin: string; seats: BandSeatMail[] }): MailBlock[] {
	return [
		para('A quick answer helps the leaders plan. Say "I\'ll be there", or "I can\'t make it".'),
		...bandSeatBlocks(i.seats),
		button('Answer on the hub', hub(i.origin, '/worship-team/band'), { arrow: true }),
		thanks(THANKS.band)
	];
}

/** Welcome for a new band member, once. */
export function bandWelcomeBlocks(i: { origin: string; leaders?: string }): MailBlock[] {
	return [
		para('Here is how the band side of the hub works.'),
		steps([
			{ title: 'Sign in', text: 'Use this email address. There is no password to remember.' },
			{
				title: 'See your seats',
				text: 'Each seat comes with the call time, the rehearsal and the set.'
			},
			{
				title: 'Say if you can be there',
				text: 'One tap, either way. A quick answer helps the leaders plan.'
			}
		]),
		button('Open the band page', hub(i.origin, '/worship-team/band'), { arrow: true }),
		...(i.leaders ? [para(`Questions? Ask ${i.leaders}.`)] : []),
		thanks(THANKS.welcome)
	];
}

/** The band's month: the reader's own seats, plus counts for the band as a whole (no names). */
export function bandMonthlyBlocks(i: {
	origin: string;
	monthName: string;
	seats: { date: string; service: string; position: string }[];
	open: number;
	declined: number;
	covered: number;
}): MailBlock[] {
	return [
		para(
			i.seats.length
				? `Here is your band month for ${i.monthName}.`
				: `Here is how the band looks for ${i.monthName}.`
		),
		...(i.seats.length
			? [
					sectionTitle('Your seats'),
					details(
						i.seats.map((s) => [
							monthDay(s.date),
							`${s.position}, ${serviceName(s.service, s.date)}`
						])
					)
				]
			: []),
		sectionTitle('The band this month'),
		statTiles([
			{ value: String(i.open), label: i.open === 1 ? 'open seat' : 'open seats' },
			{
				value: String(i.declined),
				label: i.declined === 1 ? 'seat needed cover' : 'seats needed cover'
			},
			{ value: String(i.covered), label: 'now covered' }
		]),
		button('Open my seats', hub(i.origin, '/worship-team/band'), { arrow: true }),
		thanks(THANKS.band)
	];
}

/** One service's time as the choir emails draw it. */
export interface ChoirService {
	name: string;
	time: string;
}

/** Welcome for someone put on the choir list, once. */
export function choirWelcomeBlocks(i: { origin: string }): MailBlock[] {
	return [
		para('You are on the choir list. Here is what that means.'),
		steps([
			{
				title: 'A note each week',
				text: 'The coming Sunday, the service times and, once it is ready, the order of service.'
			},
			{
				title: 'A note each month',
				text: "The month's Sundays and service times."
			},
			{
				title: 'Sign in any time',
				text: 'Use this email address. There is no password to remember.'
			}
		]),
		button('Open the worship page', hub(i.origin, '/worship-team'), { arrow: true }),
		thanks(THANKS.welcome)
	];
}

/**
 * The choir's Sunday: the date, the service times and, only where the planner's file has been read,
 * the order of worship as item titles. Nothing else from the order, and no names.
 */
export function choirWeekBlocks(i: {
	origin: string;
	date: string;
	services: ChoirService[];
	orders: { service: string; titles: string[] }[];
}): MailBlock[] {
	return [
		para(`Here is Sunday, ${monthDay(i.date)}.`),
		...(i.services.length
			? [details(i.services.map((s): [string, string] => [s.name, s.time]))]
			: []),
		...i.orders.flatMap((o) => [
			sectionTitle(`${serviceName(o.service, i.date)} order of service`),
			bullets(o.titles)
		]),
		button('Open the worship page', hub(i.origin, '/worship-team'), { arrow: true }),
		thanks(THANKS.choir)
	];
}

/** The choir's month: the Sundays with their times, and how much team news there is. Generic. */
export function choirMonthlyBlocks(i: {
	origin: string;
	monthName: string;
	sundays: { date: string; services: ChoirService[] }[];
	news: number;
}): MailBlock[] {
	return [
		para(`Here are the Sundays in ${i.monthName}.`),
		details(
			i.sundays.map((s): [string, string] => [
				monthDay(s.date),
				s.services.map((x) => `${x.name} ${x.time}`).join(', ') || 'Times to come'
			])
		),
		...(i.news
			? [
					para(
						i.news === 1
							? 'There is 1 team news post this month.'
							: `There are ${i.news} team news posts this month.`
					)
				]
			: []),
		button('Open the worship page', hub(i.origin, '/worship-team'), { arrow: true }),
		thanks(THANKS.choir)
	];
}

/** A worship leader's alert: what happened, first names only, and the place to settle it. */
export function bandAlertBlocks(i: {
	origin: string;
	line: string;
	path: string;
	/** The button's words: the page it opens. */
	button: string;
	rows?: [string, string][];
}): MailBlock[] {
	return [
		para(i.line),
		...(i.rows?.length ? [details(i.rows)] : []),
		button(i.button, hub(i.origin, i.path), { arrow: true }),
		thanks(THANKS.leaders)
	];
}
