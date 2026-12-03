// Previews of three FUTURE "slim" emails (nothing is sent: /admin/emails only shows them).
// Pure builders: data in, { subject, preheader, html, text } out. The HTML is email-client
// safe: table layout, inline styles, no scripts, light only (the shared look, see the shell
// section below).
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
// The look every Crestview email shares (2026-12-03): one white card with rounded corners on a
// soft page, the Media Team logo at the top, the church's details under the card. It is the
// same look as the rota script's em_shell_ (AV Rota/weekly_email.gs), so emails from the hub and
// the Sheet match. Light only: the logo is made for white and a forced dark card would hide it.

const FONT = "Figtree, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const SERIF = "Merriweather, Georgia, 'Times New Roman', serif";
const FONTS_URL =
	'https://fonts.googleapis.com/css2?family=Figtree:wght@400;700;800&family=Merriweather:wght@400;700&display=swap';
/** The church's own logo: the fallback when a builder is given no `logo`. */
const LOGO_URL =
	'https://crestviewchurch.com/wp-content/uploads/2025/04/CPC_Logo_WHITE_233x54-3.png';
/**
 * The Media Team logo as a PNG for email (static/email, served by the hub). Callers pass
 * origin + this as `logo`; it already says "MEDIA TEAM", so the typed label is left out.
 */
export const EMAIL_LOGO_PATH = '/email/media-team-logo.png';
export const TEAM_NAME = 'Crestview Media Team';
const ADDRESS = '9463 Cincinnati-Columbus Rd., West Chester, OH 45069 &middot; 513-777-6555';
const C = {
	page: '#EEF2F5',
	edge: '#DCE5EB',
	hair: '#E3EAEF',
	navy: '#274755',
	blue: '#1B7EAC',
	ink: '#1E2A30',
	ink2: '#4A5A62'
};
const NOT_YET = '(the link is filled in when this is sent)';

interface Block {
	/** Escaped HTML. */
	html: string;
	text: string;
}

const para = (s: string): Block => ({
	html: `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};">${esc(s)}</p>`,
	text: s
});

const heading = (s: string): Block => ({
	html: `<h1 style="margin:0 0 14px 0;font-family:${SERIF};font-size:24px;line-height:32px;font-weight:700;color:${C.navy};">${esc(s)}</h1>`,
	text: s.toUpperCase()
});

const bullets = (items: string[]): Block => ({
	html: `<ul style="margin:0 0 14px 0;padding:0 0 0 22px;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};">${items
		.map((i) => `<li style="margin:0 0 6px 0;">${esc(i)}</li>`)
		.join('')}</ul>`,
	text: items.map((i) => `- ${i}`).join('\n')
});

const isReal = (href: string | undefined) => !!href && href !== '#';

function button(label: string, href: string | undefined): Block {
	return {
		html: `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px 0;"><tr><td bgcolor="${C.blue}" height="48" style="background-color:${C.blue};border:1px solid ${C.blue};border-radius:10px;height:48px;"><a href="${esc(href || '#')}" style="display:inline-block;padding:13px 24px;font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">${esc(label)}</a></td></tr></table>`,
		text: `${label}: ${isReal(href) ? href : NOT_YET}`
	};
}

function quietLink(label: string, href: string | undefined): Block {
	return {
		html: `<p style="margin:12px 0 14px 0;font-family:${FONT};font-size:16px;line-height:24px;"><a href="${esc(href || '#')}" style="color:${C.ink2};text-decoration:underline;">${esc(label)}</a></p>`,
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
				`<li style="margin:0 0 6px 0;"><a href="${esc(n.href)}" style="color:${C.blue};text-decoration:underline;">${esc(n.title)}</a></li>`
		)
		.join('');
	const all = allHref
		? `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:16px;line-height:24px;"><a href="${esc(allHref)}" style="color:${C.ink2};text-decoration:underline;">All team news</a></p>`
		: '';
	return {
		html: `<div style="margin:22px 0 0 0;padding:20px 0 0 0;border-top:1px solid ${C.hair};"><h2 style="margin:0 0 8px 0;font-family:${SERIF};font-size:18px;line-height:26px;font-weight:700;color:${C.navy};">Team news</h2><ul style="margin:0 0 10px 0;padding:0 0 0 22px;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};">${li}</ul>${all}</div>`,
		text: [
			'TEAM NEWS',
			...items.map((n) => `- ${n.title}: ${n.href}`),
			...(allHref ? [`All team news: ${allHref}`] : [])
		].join('\n')
	};
}

function shell(subject: string, preheader: string, blocks: Block[], logo?: string): EmailPreview {
	const body = blocks.map((b) => b.html).join('\n');
	const head = logo
		? `<td valign="middle"><img src="${esc(logo)}" alt="${esc(TEAM_NAME)}" width="180" style="display:block;border:0;width:180px;height:auto;"></td>`
		: `<td valign="middle"><img src="${LOGO_URL}" alt="${esc(CHURCH_NAME)}" width="150" style="display:block;border:0;width:150px;height:auto;"></td>
<td valign="middle" align="right" style="font-family:${FONT};font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.ink2};">Media Team</td>`;
	const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title>
<link href="${FONTS_URL}" rel="stylesheet">
<style>
@media (max-width: 620px) {
  .em-pad { padding: 26px 20px 30px !important; }
  .em-head { padding: 18px 20px !important; }
}
</style>
</head>
<body bgcolor="${C.page}" style="margin:0;padding:0;background-color:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page};font-size:1px;line-height:1px;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background-color:${C.page};">
<tr><td align="center" style="padding:28px 12px 36px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;">
<tr><td bgcolor="#ffffff" style="background-color:#ffffff;border:1px solid ${C.edge};border-radius:16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td class="em-head" style="padding:22px 36px;border-bottom:1px solid ${C.hair};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
${head}
</tr></table>
</td></tr>
<tr><td class="em-pad" style="padding:32px 36px 36px 36px;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};">
${body}
</td></tr>
</table>
</td></tr>
<tr><td align="center" style="padding:22px 24px 0 24px;font-family:${FONT};font-size:13px;line-height:20px;color:${C.ink2};"><b style="color:${C.navy};">${esc(CHURCH_NAME)}</b><br>${ADDRESS}<br>${esc(FOOTER)}</td></tr>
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
	/** Absolute address of the Media Team logo PNG (origin + EMAIL_LOGO_PATH). */
	logo?: string;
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
		blocks,
		i.logo
	);
}

// ---------- 2. Friday reminder ----------

export interface FridayInput {
	name: string;
	row: PreviewRow;
	jobs: MyJob[];
	links: PreviewLinks;
	logo?: string;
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
		blocks,
		i.logo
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
	logo?: string;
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
		blocks,
		i.logo
	);
}
