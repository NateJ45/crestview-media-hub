// What is inside each member email (docs/DESIGN.md "Emails"): the senders and the leaders' test
// samples both draw from here, so a test looks like the real one. Pure: dates, jobs and words come
// in. Each email gives its detail, one button or two, and one plain line of thanks. Names nobody
// but the reader (and a first Sunday's buddy, by first name).
import {
	button,
	details,
	eventCard,
	monthDay,
	para,
	statTiles,
	steps,
	sundayCard,
	type EventCardInput,
	type MailBlock
} from './email-kit.js';
import type { MyJob } from './team-sundays.js';

export const THANKS = {
	rota: 'Thanks for checking. Sundays work because people like you keep an eye on them.',
	ask: 'Thank you for considering it. A quick answer helps either way.',
	covered: 'Thanks for saying early. It made this easy.',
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
	away: 'Thanks. It saves asking you to swap later.'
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
		button('See my Sundays', hub(i.origin, '/my')),
		thanks(THANKS.rota)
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

export function coveredBlocks(i: { origin: string; date: string; job: string }): MailBlock[] {
	return [
		para('Someone has taken your job, so there is nothing more to do.'),
		details([
			['Day', monthDay(i.date)],
			['Job', i.job]
		]),
		button('See my Sundays', hub(i.origin, '/my')),
		thanks(THANKS.covered)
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
		button('Open my Sundays', hub(i.origin, '/my')),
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
		button('Open this Sunday', hub(i.origin, '/my/this-sunday')),
		thanks(i.kind === 'standby' ? THANKS.standby : THANKS.learning)
	];
}

export function newsBlocks(i: { origin: string; path: string; words: string }): MailBlock[] {
	return [para(i.words), button('Read it in the hub', hub(i.origin, i.path)), thanks(THANKS.news)];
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

export function kitBlocks(i: { origin: string; item: string; due: string }): MailBlock[] {
	return [
		para('When it is back, mark it returned on the kit page.'),
		details([
			['Item', i.item],
			['Due back', monthDay(i.due)]
		]),
		button('Open the kit page', hub(i.origin, '/my/kit')),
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

export function welcomeBlocks(i: { origin: string; leaders?: string }): MailBlock[] {
	return [
		para('Here is what the first few weeks look like.'),
		steps([
			{ title: 'Sign in', text: 'Use this email address. There is no password to remember.' },
			{ title: 'Look at your first steps', text: 'Short guides for your job, at your own pace.' },
			{ title: 'Come and shadow', text: 'Someone sits with you until you feel ready.' }
		]),
		button('Open the hub', hub(i.origin, '/my')),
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
		button('Open the hub', hub(i.origin, '/my')),
		thanks(THANKS.digest)
	];
}

export function cantBlocks(i: { origin: string; date: string; job: string }): MailBlock[] {
	return [
		para('Someone cannot make it, so this job needs a person.'),
		details([
			['Day', monthDay(i.date)],
			['Job', i.job]
		]),
		button('Find cover', hub(i.origin, '/admin'))
	];
}

/** The queue's kinds in words a leader reads. */
const WAITING: Record<string, string> = {
	gap: 'Jobs with nobody',
	fault: 'Faults reported',
	enquiry: 'People asking to try',
	signoff: 'Sign-offs ready',
	swap: 'Swaps to decide',
	offer: 'Offers to help'
};
export const waitingWord = (kind: string) =>
	WAITING[kind] ?? kind.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function leadersBlocks(i: {
	origin: string;
	counts: [string, number][];
	month?: string;
}): MailBlock[] {
	return [
		...(i.counts.length
			? [details(i.counts.map(([kind, n]) => [waitingWord(kind), `${n} waiting`]))]
			: []),
		...(i.month ? [para(i.month)] : []),
		button('Open Needs you', hub(i.origin, '/admin')),
		thanks(THANKS.leaders)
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
		button('See the month to print', hub(i.origin, `/my/rota/month?month=${i.month}`)),
		...(i.subscribe ? [subscribeButton(i.origin)] : []),
		thanks(THANKS.dates)
	];
}

export function awayBlocks(i: { origin: string }): MailBlock[] {
	return [
		para('Add them now and the next draft leaves those days free.'),
		button('Add away dates', hub(i.origin, '/my/availability')),
		thanks(THANKS.away)
	];
}

export function yearBlocks(i: { origin: string; year: string; served: number }): MailBlock[] {
	return [
		statTiles([
			{
				value: String(i.served),
				label: i.served === 1 ? 'Sunday served' : 'Sundays served',
				sub: `in ${i.year}`
			}
		]),
		para('Every one of those was a morning people could see, hear and join from home. Thank you.'),
		button('Open the hub', hub(i.origin, '/my'))
	];
}
