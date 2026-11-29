// Previews of three FUTURE "slim" emails (nothing is sent: /admin/emails only shows them).
// Pure builders: data in, { subject, preheader, html, text } out. The HTML is email-client
// safe: table layout, inline styles, no scripts, no external CSS; a small dark-mode block
// that the inline light version does not depend on.
import type { MyJob } from './team-sundays.js';
import { withAmPm } from '#lib/team.js';
import {
	EMAIL_DEFAULTS,
	fillTokens,
	paragraphs,
	type EmailCopy,
	type EmailKind
} from '#lib/email-templates.js';

export const CHURCH_NAME = 'Crestview Presbyterian Church';
const FOOTER = "You get this because you're on the Crestview Media Team rota.";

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

// ---------- small helpers ----------

export function esc(value: unknown): string {
	return String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** "November 29" */
export function monthDay(iso: string): string {
	return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

export const firstName = (rota: string) => rota.trim().split(/\s+/)[0] || rota;

const clock = (t: string | null) => (t ? withAmPm(t) : '');

/** "Sound, Traditional, 9:30 am" */
function jobLine(j: MyJob, withRoom = false): string {
	const parts = [`${j.role}, ${j.service}`];
	if (j.time) parts.push(clock(j.time));
	if (withRoom) parts.push(j.room);
	return parts.join(', ');
}

function timesLine(row: PreviewRow): string {
	return row.times
		.filter((x) => x.time)
		.map((x) => `${x.service} ${clock(x.time)}`)
		.join(', ');
}

// ---------- the HTML shell ----------

const FONT = "Figtree, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const NOT_YET = '(the link is filled in when this is sent)';

interface Block {
	/** Escaped HTML. */
	html: string;
	text: string;
}

const para = (s: string): Block => ({
	html: `<p class="ink" style="margin:0 0 16px 0;font-size:18px;line-height:28px;color:#1d1a18;">${esc(s)}</p>`,
	text: s
});

const heading = (s: string): Block => ({
	html: `<h1 class="head" style="margin:0 0 16px 0;font-size:26px;line-height:34px;font-weight:700;color:#032868;">${esc(s)}</h1>`,
	text: s.toUpperCase()
});

const bullets = (items: string[]): Block => ({
	html: `<ul class="ink" style="margin:0 0 16px 0;padding:0 0 0 24px;font-size:18px;line-height:28px;color:#1d1a18;">${items
		.map((i) => `<li style="margin:0 0 6px 0;">${esc(i)}</li>`)
		.join('')}</ul>`,
	text: items.map((i) => `- ${i}`).join('\n')
});

const isReal = (href: string | undefined) => !!href && href !== '#';

function button(label: string, href: string | undefined): Block {
	return {
		html: `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px 0;"><tr><td bgcolor="#032868" class="btn" style="background-color:#032868;border-radius:10px;"><a href="${esc(href || '#')}" class="btna" style="display:block;padding:16px 28px;font-family:${FONT};font-size:18px;line-height:24px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">${esc(label)}</a></td></tr></table>`,
		text: `${label}: ${isReal(href) ? href : NOT_YET}`
	};
}

function quietLink(label: string, href: string | undefined): Block {
	return {
		html: `<p style="margin:0 0 16px 0;font-size:16px;line-height:24px;"><a href="${esc(href || '#')}" class="lnk" style="color:#032868;text-decoration:underline;">${esc(label)}</a></p>`,
		text: `${label}: ${isReal(href) ? href : NOT_YET}`
	};
}

/** The editable opening or closing, tokens filled, as paragraphs. */
function copyParas(text: string | undefined, values: Record<string, string>): Block[] {
	return paragraphs(fillTokens(text ?? '', values)).map(para);
}

function subjectOf(kind: EmailKind, copy: EmailCopy | undefined, values: Record<string, string>) {
	return oneLine(fillTokens(copy?.subject || EMAIL_DEFAULTS[kind].subject, values));
}

/** "Team news" with up to three linked titles, and a quiet link to all of it. */
function newsList(items: { title: string; href: string }[], allHref?: string): Block {
	const li = items
		.map(
			(n) =>
				`<li style="margin:0 0 6px 0;"><a href="${esc(n.href)}" class="lnk" style="color:#032868;text-decoration:underline;">${esc(n.title)}</a></li>`
		)
		.join('');
	const all = allHref
		? `<p style="margin:0 0 16px 0;font-size:16px;line-height:24px;"><a href="${esc(allHref)}" class="lnk" style="color:#032868;text-decoration:underline;">All team news</a></p>`
		: '';
	return {
		html: `<h2 class="head" style="margin:8px 0 8px 0;font-size:20px;line-height:28px;font-weight:700;color:#032868;">Team news</h2><ul class="ink" style="margin:0 0 12px 0;padding:0 0 0 24px;font-size:18px;line-height:28px;color:#1d1a18;">${li}</ul>${all}`,
		text: [
			'TEAM NEWS',
			...items.map((n) => `- ${n.title}: ${n.href}`),
			...(allHref ? [`All team news: ${allHref}`] : [])
		].join('\n')
	};
}

function shell(subject: string, preheader: string, blocks: Block[]): EmailPreview {
	const body = blocks.map((b) => b.html).join('\n');
	const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(subject)}</title>
<style>
@media (prefers-color-scheme: dark) {
  .pg { background-color: #020e26 !important; }
  .card { background-color: #071a3a !important; }
  .ink { color: #f4f6fa !important; }
  .head { color: #8ccbf5 !important; }
  .lnk { color: #8ccbf5 !important; }
  .btn { background-color: #8ccbf5 !important; }
  .btna { color: #020e26 !important; }
  .foot { color: #a9bad3 !important; }
}
</style>
</head>
<body class="pg" bgcolor="#f7f6f3" style="margin:0;padding:0;background-color:#f7f6f3;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f7f6f3;font-size:1px;line-height:1px;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f7f6f3" class="pg" style="background-color:#f7f6f3;">
<tr><td align="center" style="padding:16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;font-family:${FONT};">
<tr><td bgcolor="#032868" style="background-color:#032868;padding:18px 24px;border-radius:12px 12px 0 0;font-family:${FONT};font-size:18px;line-height:24px;font-weight:700;color:#ffffff;">${esc(CHURCH_NAME)}</td></tr>
<tr><td bgcolor="#ffffff" class="card" style="background-color:#ffffff;padding:28px 24px 12px 24px;font-family:${FONT};border-radius:0 0 12px 12px;">
${body}
</td></tr>
<tr><td class="foot" style="padding:16px 24px;font-family:${FONT};font-size:14px;line-height:22px;color:#57514c;">${esc(FOOTER)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
	const text = [...blocks.map((b) => b.text), `--\n${CHURCH_NAME}\n${FOOTER}`].join('\n\n');
	return { subject: oneLine(subject), preheader: oneLine(preheader), html, text };
}

// ---------- 1. Wednesday ----------

export interface WednesdayInput {
	row: PreviewRow;
	/** The person's jobs on the row (empty when they are not on). */
	jobs: MyJob[];
	/** Jobs on the row that still have nobody. */
	open: number;
	links: PreviewLinks;
	/** The person's rota name (for {firstName}). */
	name?: string;
	/** The coordinators' words (subject, opening, closing); defaults when absent. */
	copy?: EmailCopy;
	/** Pinned Team news meant for this person, at most 3, with their links. */
	news?: { title: string; href: string }[];
	/** The Team news page, for "All team news". */
	newsHref?: string;
}

export function buildWednesday(i: WednesdayInput): EmailPreview {
	const date = monthDay(i.row.date);
	const values = { date, firstName: firstName(i.name ?? '') };
	const blocks: Block[] = [heading(`This Sunday, ${date}`), ...copyParas(i.copy?.intro, values)];
	const times = timesLine(i.row);
	if (i.row.special && i.row.note) blocks.push(para(i.row.note));
	if (times) blocks.push(para(`Services: ${times}.`));
	if (i.jobs.length) {
		blocks.push(para("You're on:"), bullets(i.jobs.map((j) => jobLine(j))));
	} else {
		blocks.push(para("You're not on this week."));
	}
	if (i.open > 0) {
		const what = i.open === 1 ? 'job still needs' : 'jobs still need';
		blocks.push(para(`${i.open} ${what} someone. Could you help?`));
	}
	if (i.news?.length) blocks.push(newsList(i.news, i.newsHref));
	if (i.jobs.length) {
		blocks.push(
			button("I'll be there", i.links.confirm),
			quietLink("I can't make it", i.links.cant)
		);
	} else {
		blocks.push(button('See this Sunday', i.links.sunday));
	}
	blocks.push(...viewLink(i.links.view), ...copyParas(i.copy?.closing, values));
	return shell(
		subjectOf('wednesday', i.copy, values),
		i.jobs.length
			? "You're on this Sunday. Tap to say you'll be there."
			: 'Here is what is happening this Sunday.',
		blocks
	);
}

// ---------- 2. Friday reminder ----------

export interface FridayInput {
	name: string;
	row: PreviewRow;
	jobs: MyJob[];
	links: PreviewLinks;
	copy?: EmailCopy;
}

/** Null when the person has no job on the row: nobody else gets a Friday reminder. */
export function buildFriday(i: FridayInput): EmailPreview | null {
	if (!i.jobs.length) return null;
	const date = monthDay(i.row.date);
	const values = { date, firstName: firstName(i.name) };
	const blocks: Block[] = [
		heading(`Hi ${firstName(i.name)}, you're on this Sunday`),
		...copyParas(i.copy?.intro, values),
		bullets(i.jobs.map((j) => jobLine(j, true)))
	];
	const arrive = i.jobs.filter((j) => j.arrive);
	if (arrive.length === 1 && i.jobs.length === 1) {
		blocks.push(para(`Arrive by ${clock(arrive[0].arrive)}.`));
	} else if (arrive.length) {
		blocks.push(
			para(arrive.map((j) => `${j.role}, ${j.service}: arrive by ${clock(j.arrive)}.`).join(' '))
		);
	}
	if (i.row.note) blocks.push(para(`Note: ${i.row.note}`));
	blocks.push(
		button('Open my checklist', i.links.checklist),
		quietLink("I can't make it", i.links.cant),
		...viewLink(i.links.view),
		...copyParas(i.copy?.closing, values)
	);
	return shell(
		subjectOf('friday', i.copy, values),
		`${i.jobs.map((j) => j.role).join(' and ')} on ${date}. Your checklist is one tap away.`,
		blocks
	);
}

// ---------- 3. Monthly state of the team ----------

export interface MonthlyInput {
	name: string;
	/** "November" */
	month: string;
	stats: { fillRate: number | null; open: number; onRota: number; trained: number } | null;
	sundays: { date: string; jobs: MyJob[] }[];
	/** Plain URL of My Sundays, e.g. https://hub.example/my. */
	myUrl: string;
	/** Previews only, as PreviewLinks.view. */
	viewUrl?: string;
	copy?: EmailCopy;
}

export function buildMonthly(i: MonthlyInput): EmailPreview {
	const values = { month: i.month, firstName: firstName(i.name) };
	const blocks: Block[] = [
		heading(`The Media Team in ${i.month}`),
		...copyParas(i.copy?.intro, values)
	];
	const s = i.stats;
	if (s) {
		blocks.push(
			bullets([
				s.fillRate === null
					? 'Jobs filled in the next eight weeks: none to fill'
					: `Jobs filled in the next eight weeks: ${s.fillRate}%`,
				`Jobs still open: ${s.open}`,
				`People on the rota: ${s.onRota}`,
				`People trained on a job: ${s.trained}`
			])
		);
	}
	if (i.sundays.length) {
		blocks.push(
			para(`Your Sundays in ${i.month}:`),
			bullets(
				i.sundays.map((d) => `${monthDay(d.date)}: ${d.jobs.map((j) => jobLine(j)).join('; ')}`)
			)
		);
	} else {
		blocks.push(para('You have no Sundays this month.'));
	}
	blocks.push(
		button('Open My Sundays', i.myUrl),
		...viewLink(i.viewUrl),
		...copyParas(i.copy?.closing, values)
	);
	return shell(
		subjectOf('monthly', i.copy, values),
		s && s.fillRate !== null
			? `${s.fillRate}% of jobs are filled. Here is how the team is doing.`
			: 'How the team is doing, and your Sundays.',
		blocks
	);
}
