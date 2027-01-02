// The three rota emails (Wednesday, Friday, monthly): pure builders, data in, { subject,
// preheader, html, text } out. /admin/emails previews them and the hub's own Friday reminder (friday-mail.ts) sends the Friday one. They are
// drawn with the one email design system (email-kit.ts, docs/DESIGN.md "Emails"), so a preview
// looks exactly like what is sent.
import { serviceName, jobName } from '#lib/catalog.js';
import { OPEN_JOBS_PATH } from './hub-paths.js';
import { weekdayOf } from './mail-words.js';
import { specialWords } from '#lib/service-words.js';
import type { MyJob } from './team-sundays.js';
import {
	EMAIL_DEFAULTS,
	fillTokens,
	paragraphs,
	type EmailCopy,
	type EmailKind
} from '#lib/email-templates.js';
import {
	bar,
	button,
	esc,
	firstName,
	jobLine,
	jumpTo,
	layout,
	monthDay,
	newsList,
	note,
	oneLine,
	rotaGrid,
	para,
	quietLink,
	sectionTitle,
	statTiles,
	sundayCard,
	title,
	eyebrow,
	clock,
	type GridDay,
	type HeroPicture,
	type ShareBlock,
	type MailBlock
} from './email-kit.js';

// Kept here for the files that have always imported them from this one.
export { CHURCH_NAME, EMAIL_LOGO_PATH, TEAM_NAME, esc, firstName, monthDay } from './email-kit.js';

const FOOTER = "You get this because you're on a Crestview team's schedule.";

export interface EmailPreview {
	subject: string;
	preheader: string;
	html: string;
	text: string;
}

/** One-tap links by kind; a missing kind renders as "#" (a preview of someone else, or no secret). */
export interface PreviewLinks {
	confirm?: string;
	cant?: string;
	checklist?: string;
	sunday?: string;
	/**
	 * "View in the hub": the exact notification (noticeLink). Set for the /admin/emails
	 * previews only; nothing that is sent carries it yet (docs/SWITCH.md).
	 */
	view?: string;
}

/** What every rota email can also carry: its hero picture and the person's "stop these" page. */
export interface EmailExtras {
	hero?: HeroPicture | null;
	unsubscribe?: string;
	settings?: string;
	/** The logo's address for a preview inside the hub (email-kit.ts `assets`). */
	assets?: string;
	/** The invite band (email-share.ts). */
	share?: ShareBlock | null;
}

type Block = MailBlock;

const viewLink = (href: string | undefined): Block[] =>
	href ? [quietLink('View in the hub', href)] : [];

/** The row an email is about. */
export interface PreviewRow {
	/** yyyy-MM-dd */
	date: string;
	special: boolean;
	note: string;
	/** Start times by service; time is null on a special service. */
	times: { service: string; time: string | null }[];
}

function timesLine(row: PreviewRow): string {
	if (row.special) {
		const { name, time } = specialWords(row.note);
		return time ? `${name}, ${time}` : '';
	}
	return row.times
		.filter((x) => x.time)
		.map((x) => `${serviceName(x.service, row.date)}, ${clock(x.time)}`)
		.join(' and ');
}

/** The editable opening or closing, tokens filled, as paragraphs. */
function copyParas(text: string | undefined, values: Record<string, string>): Block[] {
	return paragraphs(fillTokens(text ?? '', values)).map((s) => para(s));
}

function subjectOf(kind: EmailKind, copy: EmailCopy | undefined, values: Record<string, string>) {
	return oneLine(fillTokens(copy?.subject || EMAIL_DEFAULTS[kind].subject, values));
}

const hub = (origin: string | undefined, p: string) => (origin ? `${origin}${p}` : '#');

/** The kit's layout for a rota email: the rota footer, the go-to button for Gmail. */
function shell(
	subject: string,
	preheader: string,
	blocks: Block[],
	o: {
		origin?: string;
		label?: string;
		extras?: EmailExtras;
		action?: { url?: string; name: string };
	}
): EmailPreview {
	const s = oneLine(subject);
	const pre = oneLine(preheader);
	const action =
		o.action?.url && o.action.url !== '#' ? { url: o.action.url, name: o.action.name } : undefined;
	const { html, text } = layout({
		subject: s,
		preheader: pre,
		origin: o.origin ?? '',
		label: o.label,
		blocks,
		hero: o.extras?.hero,
		assets: o.extras?.assets,
		footNote: FOOTER,
		unsubscribe: o.extras?.unsubscribe,
		settings: o.extras?.settings,
		action,
		share: o.extras?.share
	});
	return { subject: s, preheader: pre, html, text };
}

// ---------- 1. Wednesday ----------

export interface WednesdayInput {
	row: PreviewRow;
	/** The person's jobs on the row (empty when they are not on). */
	jobs: MyJob[];
	/** Jobs on the row that still have nobody. */
	open: number;
	/** Jobs on the row that need someone, and how many have someone (for the bar); optional. */
	filled?: { filled: number; total: number };
	links: PreviewLinks;
	/** Absolute address of the Media Team logo PNG (origin + EMAIL_LOGO_PATH). */
	logo?: string;
	/** The person's rota name (for {firstName}). */
	name?: string;
	/** The coordinators' words (subject, opening, closing); defaults when absent. */
	copy?: EmailCopy;
	/** Who is on this Sunday and the next four (first names only), in date order. */
	upcoming?: GridDay[];
	/** Pinned Team news meant for this person, at most 3, with their links. */
	news?: { title: string; href: string }[];
	/** The Team news page, for "All team news". */
	newsHref?: string;
	/** The hub's address, for pictures and shortcuts; without it they are left out. */
	origin?: string;
	/** A hero picture and the person's "stop these" page, when the email has them. */
	extras?: EmailExtras;
}

export function buildWednesday(i: WednesdayInput): EmailPreview {
	const date = monthDay(i.row.date);
	const values = { date, firstName: firstName(i.name ?? '') };
	const blocks: Block[] = [
		eyebrow('This Sunday'),
		title(`This Sunday, ${date}`),
		...copyParas(i.copy?.intro, values)
	];
	const times = timesLine(i.row);
	if (i.row.special && i.row.note) blocks.push(note(i.row.note));
	if (i.jobs.length) {
		blocks.push(para("You're on:"), sundayCard(i.row.date, i.jobs, i.origin));
	} else {
		blocks.push(para("You're not on this week."));
	}
	if (times) blocks.push(para(`Services: ${times}.`));
	if (i.filled && i.filled.total > 0) {
		const { filled, total } = i.filled;
		blocks.push(
			bar(
				'This Sunday',
				(filled / total) * 100,
				filled === total ? `all ${total} jobs filled` : `${filled} of ${total} jobs filled`
			)
		);
	}
	if (i.open > 0) {
		const what = i.open === 1 ? 'job still needs' : 'jobs still need';
		blocks.push(para(`${i.open} ${what} someone. Could you help?`));
	}
	if (i.jobs.length) {
		blocks.push(
			button("I'll be there", i.links.confirm),
			button("I can't make it", i.links.cant, { quiet: true, follows: true })
		);
	} else {
		blocks.push(button('See this Sunday', i.links.sunday));
	}
	if (i.upcoming?.length) {
		blocks.push(sectionTitle("Who's on, this Sunday and the next four"));
		blocks.push(rotaGrid(i.upcoming, i.origin));
	}
	if (i.news?.length) blocks.push(newsList(i.news, i.newsHref));
	if (i.origin) {
		blocks.push(
			...jumpTo(
				[
					{
						icon: 'calendar',
						label: 'My Schedule',
						hint: 'Your next dates and jobs',
						href: hub(i.origin, '/my')
					},
					{
						icon: 'list',
						label: 'Order of service',
						hint: "This Sunday's running order",
						href: hub(i.origin, '/my/schedule/next?tab=order')
					},
					{
						icon: 'team',
						label: 'Open jobs',
						hint: 'Take one that suits you',
						href: hub(i.origin, OPEN_JOBS_PATH)
					},
					{
						icon: 'book',
						label: 'Academy',
						hint: 'Guides and courses',
						href: hub(i.origin, '/my/learn')
					}
				],
				i.origin
			)
		);
	}
	blocks.push(...viewLink(i.links.view), ...copyParas(i.copy?.closing, values));
	return shell(
		subjectOf('wednesday', i.copy, values),
		i.jobs.length
			? "You're on this Sunday. Tap to say you'll be there."
			: 'Here is what is happening this Sunday.',
		blocks,
		{
			origin: i.origin,
			extras: i.extras,
			action: i.jobs.length
				? { url: i.links.confirm, name: "I'll be there" }
				: { url: i.links.sunday, name: 'See this Sunday' }
		}
	);
}

// ---------- 2. Friday ----------

export interface FridayInput {
	/** Still learning, also learning, also standby (friday-extras.ts). */
	extraLines?: string[];
	name: string;
	/** A guardian's copy: the child's first name, said at the top. */
	forChild?: string;
	row: PreviewRow;
	jobs: MyJob[];
	links: PreviewLinks;
	/** The other services they are on that day, in order: one email for all of them. */
	also?: FridayPart[];
	logo?: string;
	copy?: EmailCopy;
	/** The hub's address, for pictures and shortcuts; without it they are left out. */
	origin?: string;
	/** A hero picture and the person's "stop these" page, when the email has them. */
	extras?: EmailExtras;
}

/** One service of a reminder that covers several. */
export type FridayPart = Pick<FridayInput, 'row' | 'jobs' | 'links' | 'extraLines'>;

/** One service in a reminder for several: its name and time, the jobs, and its own answers. */
function servicePart(p: FridayPart, origin: string | undefined): Block[] {
	const heading = timesLine(p.row) || p.row.note || 'Special service';
	return [
		sectionTitle(heading),
		sundayCard(p.row.date, p.jobs, origin),
		...(p.row.note && p.row.note !== heading ? [note(`Note: ${p.row.note}`)] : []),
		...(p.extraLines ?? []).map((line) => note(line)),
		button("I'll be there", p.links.confirm),
		button("I can't make it", p.links.cant, { quiet: true, follows: true }),
		quietLink('Open my checklist', p.links.checklist)
	];
}

/** Null when the person has no job on the row: nobody else gets a Friday reminder. */
export function buildFriday(i: FridayInput): EmailPreview | null {
	if (!i.jobs.length) return null;
	const date = monthDay(i.row.date);
	const values = { date, firstName: firstName(i.name) };
	// A special on another day borrows this email: "this Sunday" becomes "this Wednesday", the
	// leaders' own words included, and its links open that date.
	const day = weekdayOf(i.row.date);
	const sunday = day === 'Sunday';
	const said = (s: string) => (sunday ? s : s.replace(/\b(this) Sunday\b/gi, `$1 ${day}`));
	const copy = i.copy && {
		...i.copy,
		subject: said(i.copy.subject),
		intro: said(i.copy.intro),
		closing: said(i.copy.closing)
	};
	const page = sunday ? '/my/schedule/next' : `/my/schedule/${i.row.date}`;
	const parts: FridayPart[] = i.also?.length ? [i, ...i.also] : [];
	const count = parts.length === 2 ? 'two' : String(parts.length);
	const blocks: Block[] = [
		...(i.forChild ? [note(`This email is for ${i.forChild}. You get it as their guardian.`)] : []),
		eyebrow(sunday ? 'Sunday reminder' : 'Reminder'),
		title(`Hi ${firstName(i.name)}, you're on ${said('this Sunday')}`),
		...copyParas(copy?.intro, values)
	];
	if (parts.length) {
		blocks.push(
			para(`You are on ${count} services that day. Please answer for each one.`),
			...parts.flatMap((p) => servicePart(p, i.origin))
		);
	} else {
		blocks.push(sundayCard(i.row.date, i.jobs, i.origin));
		if (i.row.note) blocks.push(note(`Note: ${i.row.note}`));
		for (const line of i.extraLines ?? []) blocks.push(note(line));
		blocks.push(
			button('Open my checklist', i.links.checklist),
			button("I can't make it", i.links.cant, { quiet: true, follows: true })
		);
	}
	if (i.origin) {
		blocks.push(
			...jumpTo(
				[
					{
						icon: 'list',
						label: 'Order of service',
						hint: 'Every item and its start time',
						href: hub(i.origin, `${page}?tab=order`)
					},
					{
						icon: 'calendar',
						label: said('This Sunday'),
						hint: "Who's on with you",
						href: hub(i.origin, page)
					},
					{
						icon: 'book',
						label: 'Brush up',
						hint: 'Guides for your job',
						href: hub(i.origin, '/my/learn')
					},
					{
						icon: 'help',
						label: "Something's wrong?",
						hint: 'Quick fixes in the booth',
						href: hub(i.origin, '/my/help')
					}
				],
				i.origin
			)
		);
	}
	blocks.push(...viewLink(i.links.view), ...copyParas(copy?.closing, values));
	return shell(
		said(subjectOf('friday', copy, values)),
		parts.length
			? `You are on ${count} services on ${date}. Please answer for each one.`
			: `${i.jobs.map((j) => jobName(j.role)).join(' and ')} on ${date}. Your checklist is one tap away.`,
		blocks,
		{
			origin: i.origin,
			extras: i.extras,
			// Gmail shows one button for the whole email, so a day with several services has none.
			action: parts.length ? undefined : { url: i.links.checklist, name: 'Open my checklist' }
		}
	);
}

// ---------- 3. Monthly ----------

export interface MonthlyInput {
	name: string;
	/** "November" */
	month: string;
	/** AV team numbers. Never shown to a Creative-only reader (`team: 'creative'`). */
	stats: { fillRate: number | null; open: number; onRota: number; trained: number } | null;
	/**
	 * Whose numbers to show. 'creative' is a reader whose jobs are Photo or Video only
	 * (TEAM-AUDIENCES-PLAN slice 2): no AV "jobs filled/open" tiles, their own slot line instead.
	 * Defaults to 'av'.
	 */
	team?: 'av' | 'creative';
	/** Photo and Video cover over the next eight weeks, for a Creative-only reader. */
	creative?: CreativeCover | null;
	sundays: { date: string; jobs: MyJob[] }[];
	/** Plain URL of My Sundays, e.g. https://hub.example/my. */
	myUrl: string;
	/** Previews only, as PreviewLinks.view. */
	viewUrl?: string;
	logo?: string;
	copy?: EmailCopy;
	/** The hub's address, for pictures and shortcuts; without it they are left out. */
	origin?: string;
	/** A hero picture and the person's "stop these" page, when the email has them. */
	extras?: EmailExtras;
}

/** Sundays in the next eight weeks whose Photo (or Video) slot has someone, out of those that need one. */
export interface CreativeCover {
	photo: { filled: number; total: number };
	video: { filled: number; total: number };
}

/** "Photo: 5 of 8 Sundays have someone" (the creative slot line), or null with nothing to say. */
export function creativeLine(c: CreativeCover | null | undefined): string | null {
	if (!c) return null;
	const part = (label: string, x: { filled: number; total: number }) =>
		x.total > 0 ? `${label}: ${x.filled} of ${x.total} Sundays have someone` : null;
	const parts = [part('Photo', c.photo), part('Video', c.video)].filter(Boolean);
	return parts.length ? `${parts.join('. ')}, in the next eight weeks.` : null;
}

export function buildMonthly(i: MonthlyInput): EmailPreview {
	const values = { month: i.month, firstName: firstName(i.name) };
	const blocks: Block[] = [
		eyebrow('Your month'),
		title(`Media & Worship in ${i.month}`),
		...copyParas(i.copy?.intro, values)
	];
	const creativeOnly = i.team === 'creative';
	// A Creative-only reader never gets the AV team's numbers.
	const s = creativeOnly ? null : i.stats;
	const mine = i.sundays.length;
	// A special on another day is one of theirs too, and no Sunday.
	const all = i.sundays.every((d) => weekdayOf(d.date) === 'Sunday');
	const [one, many] = all ? ['Sunday', 'Sundays'] : ['date', 'dates'];
	blocks.push(
		statTiles([
			{
				value: String(mine),
				label: `${mine === 1 ? one : many} for you`.replace(/^./, (c) => c.toUpperCase()),
				sub: `in ${i.month}`
			},
			...(s
				? [
						{
							value: s.fillRate === null ? 'None' : `${s.fillRate}%`,
							label: 'Jobs filled',
							sub: 'next eight weeks',
							text:
								s.fillRate === null
									? 'Jobs filled in the next eight weeks: none to fill'
									: `Jobs filled in the next eight weeks: ${s.fillRate}%`
						},
						{
							value: String(s.open),
							label: s.open === 1 ? 'Job open' : 'Jobs open',
							sub: 'could you help?',
							text: `Jobs still open: ${s.open}`
						}
					]
				: [])
		])
	);
	if (s && s.fillRate !== null) {
		blocks.push(bar('Team schedule', s.fillRate, `${s.fillRate}% of the next eight weeks filled`));
	}
	const slotLine = creativeOnly ? creativeLine(i.creative) : null;
	if (slotLine) blocks.push(para(slotLine));
	if (s) {
		blocks.push({
			...para(
				`${s.onRota} people are on the schedule, and ${s.trained} are trained on at least one job.`
			),
			text: `People on the schedule: ${s.onRota}\nPeople trained on a job: ${s.trained}`
		});
	}
	if (mine) {
		blocks.push(sectionTitle(`Your ${mine === 1 ? one : many} in ${i.month}`));
		for (const d of i.sundays) {
			const text = `${monthDay(d.date)}: ${d.jobs.map((j) => jobLine(j, false, d.date)).join('; ')}`;
			blocks.push(sundayCard(d.date, d.jobs, i.origin, text));
		}
	} else {
		blocks.push(para('You have no Sundays this month.'));
	}
	blocks.push(button('Open My Schedule', i.myUrl));
	// The calendar page, never the private feed address: a forwarded email would leak it.
	if (i.origin)
		blocks.push(
			button('Subscribe to your Sundays', hub(i.origin, '/my/calendar'), {
				quiet: true,
				follows: true
			})
		);
	if (i.origin) {
		blocks.push(
			...jumpTo(
				[
					{
						icon: 'team',
						label: 'Open jobs',
						hint: 'Take one that suits you',
						href: hub(i.origin, OPEN_JOBS_PATH)
					},
					{
						icon: 'chart',
						label: 'Your progress',
						hint: 'Levels, badges and paths',
						href: hub(i.origin, '/my/learn/progress')
					},
					{
						icon: 'mail',
						label: 'Team news',
						hint: 'What is new this month',
						href: hub(i.origin, '/my/news')
					},
					{
						icon: 'check',
						label: 'Swap a Sunday',
						hint: 'Trade a date with someone',
						href: hub(i.origin, '/my/swap')
					}
				],
				i.origin
			)
		);
	}
	blocks.push(...viewLink(i.viewUrl), ...copyParas(i.copy?.closing, values));
	return shell(
		subjectOf('monthly', i.copy, values),
		s && s.fillRate !== null
			? `${s.fillRate}% of jobs are filled. Here is how the team is doing.`
			: creativeOnly
				? `Your Sundays, and how ${jobName('photo')} and ${jobName('video')} look.`
				: 'How the team is doing, and your Sundays.',
		blocks,
		{
			origin: i.origin,
			extras: i.extras,
			action: { url: i.myUrl, name: 'Open My Schedule' }
		}
	);
}
