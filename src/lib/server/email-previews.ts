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

/**
 * A button whose whole surface is the link: the `<a>` is a block that carries the padding, so a
 * tap anywhere on the colour opens it (2026-12-03, Nathan). Full width on a phone (`em-btn`).
 * `quiet` = white with a navy edge, for the second choice ("I can't make it"); `follows` = sits
 * just under another button.
 */
function button(
	label: string,
	href: string | undefined,
	opts: { quiet?: boolean; follows?: boolean } = {}
): Block {
	const bg = opts.quiet ? '#ffffff' : C.blue;
	const edge = opts.quiet ? C.navy : C.blue;
	const ink = opts.quiet ? C.navy : '#ffffff';
	return {
		html: `<table role="presentation" class="em-btn" cellpadding="0" cellspacing="0" border="0" style="margin:${opts.follows ? '10px' : '22px'} 0 8px 0;"><tr><td align="center" bgcolor="${bg}" style="background-color:${bg};border:${opts.quiet ? 2 : 1}px solid ${edge};border-radius:10px;"><a href="${esc(href || '#')}" style="display:block;padding:${opts.quiet ? '12px' : '13px'} 26px;font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:${ink};text-decoration:none;text-align:center;border-radius:10px;">${esc(label)}</a></td></tr></table>`,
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
  .em-tile { padding: 12px 10px !important; }
  .em-col { display: block !important; width: 100% !important; padding: 0 0 10px 0 !important; }
  .em-btn { width: 100% !important; }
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

// ---------- richer blocks (2026-12-03) ----------
// Pictures are PNG badges served by the hub from static/email/ (scripts/email-icons.mjs): Gmail and
// Outlook cannot show SVG. Every picture sits beside its word, so an email with pictures blocked
// still reads. Bars are table cells with a percentage width, never images, so they survive blocked
// images and dark mode and a screen reader reads the words. The rota script's em_* blocks
// (AV Rota/weekly_email.gs) draw the same things; change both together.

const SOFT = '#F5F8FA';
const MUTED = '#E3EAEF';
const META = `font-family:${FONT};font-size:14px;line-height:20px;color:${C.ink2};`;
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS_SHORT = [
	'JAN',
	'FEB',
	'MAR',
	'APR',
	'MAY',
	'JUN',
	'JUL',
	'AUG',
	'SEP',
	'OCT',
	'NOV',
	'DEC'
];

/** A hosted badge, or nothing when the email has no origin (tests, a broken setting). */
function badge(origin: string | undefined, file: string, size = 32): string {
	if (!origin) return '';
	return `<img src="${esc(origin)}/email/${esc(file)}.png" width="${size}" height="${size}" alt="" style="display:block;border:0;width:${size}px;height:${size}px;">`;
}

const panel = (inner: string, pad = '16px 18px') =>
	`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${SOFT}" style="margin:6px 0 20px 0;background-color:${SOFT};border:1px solid ${C.hair};border-radius:14px;border-collapse:separate;"><tr><td style="padding:${pad};">${inner}</td></tr></table>`;

const sectionTitle = (s: string): Block => ({
	html: `<h2 style="margin:26px 0 10px 0;font-family:${SERIF};font-size:18px;line-height:26px;font-weight:700;color:${C.navy};">${esc(s)}</h2>`,
	text: s.toUpperCase()
});

/**
 * A job's details one to a line (2026-12-03, Nathan: one long line read badly): the service and
 * time, when to arrive, then the room. Plain text, escaped by the caller.
 */
function jobLines(j: MyJob): string[] {
	const lines = [
		j.time ? `${j.service}, ${clock(j.time)}${j.also ? ` and ${clock(j.also)}` : ''}` : j.service
	];
	if (j.arrive) lines.push(`Arrive by ${clock(j.arrive)}`);
	if (j.room) lines.push(j.room);
	// Keep "11:00 am" on one line on a phone.
	return lines.map((l) => l.replace(/ (am|pm)\b/g, ' $1'));
}

/** The date block and the person's jobs, each with its job badge. */
function sundayCard(iso: string, jobs: MyJob[], origin?: string, text?: string): Block {
	const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
	const date = `<td width="72" valign="top" style="width:72px;"><table role="presentation" width="72" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.navy}" style="background-color:${C.navy};border-radius:12px;"><tr><td align="center" style="padding:10px 4px 12px 4px;font-family:${FONT};color:#ffffff;"><div style="font-size:12px;line-height:16px;font-weight:800;letter-spacing:.12em;">${WEEKDAYS[d.getUTCDay()]}</div><div style="font-family:${SERIF};font-size:30px;line-height:36px;font-weight:700;">${d.getUTCDate()}</div><div style="font-size:12px;line-height:16px;font-weight:800;letter-spacing:.12em;">${MONTHS_SHORT[d.getUTCMonth()]}</div></td></tr></table></td>`;
	// Badge and job name share one 32px line so they sit level; the details hang under the name.
	const rows = jobs
		.map((j, n) => {
			const icon = badge(origin, `job-${j.tone}`);
			const lines = jobLines(j)
				.map((l) => `<div style="${META}padding-top:2px;">${esc(l)}</div>`)
				.join('');
			const divider = n
				? `<tr><td colspan="${icon ? 2 : 1}" style="padding:12px 0;"><div style="border-top:1px solid ${C.edge};height:0;font-size:0;line-height:0;">&nbsp;</div></td></tr>`
				: '';
			return `${divider}<tr>${icon ? `<td width="44" valign="top" style="width:44px;">${icon}</td>` : ''}<td valign="top"><div style="font-family:${FONT};font-size:17px;line-height:32px;font-weight:700;color:${C.ink};">${esc(j.role)}</div>${lines}</td></tr>`;
		})
		.join('');
	const right = `<td valign="top" style="padding-left:18px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td>`;
	return {
		html: panel(
			`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${date}${right}</tr></table>`,
			'16px'
		),
		text:
			text ??
			[monthDay(iso), ...jobs.map((j) => `- ${jobLine(j, true)}`), ...arriveLines(jobs)].join('\n')
	};
}

/** The arrive-by words for the plain text version. */
function arriveLines(jobs: MyJob[]): string[] {
	const arrive = jobs.filter((j) => j.arrive);
	if (arrive.length === 1 && jobs.length === 1) return [`Arrive by ${clock(arrive[0].arrive)}.`];
	return arrive.map((j) => `${j.role}, ${j.service}: arrive by ${clock(j.arrive)}.`);
}

/** Up to three numbers, each with its word (and an optional comparison), side by side. */
function statTiles(tiles: { value: string; label: string; sub?: string; text?: string }[]): Block {
	const w = Math.floor(100 / tiles.length);
	const cells = tiles
		.map(
			(t, n) =>
				`<td width="${w}%" valign="top" style="width:${w}%;padding:0 ${n < tiles.length - 1 ? '8px' : '0'} 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${SOFT}" style="background-color:${SOFT};border:1px solid ${C.hair};border-radius:12px;border-collapse:separate;"><tr><td class="em-tile" style="padding:14px 16px;"><div style="font-family:${SERIF};font-size:28px;line-height:34px;font-weight:700;color:${C.navy};">${esc(t.value)}</div><div style="font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;color:${C.ink};">${esc(t.label)}</div>${t.sub ? `<div style="${META}">${esc(t.sub)}</div>` : ''}</td></tr></table></td>`
		)
		.join('');
	return {
		html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px 0;"><tr>${cells}</tr></table>`,
		text: tiles
			.map((t) => t.text ?? `${t.label}: ${t.value}${t.sub ? ` (${t.sub})` : ''}`)
			.join('\n')
	};
}

/** One bar: a label, the bar, and the words for the number (never colour alone). */
function bar(label: string, pct: number, words: string, colour: string = C.blue): Block {
	const p = Math.max(0, Math.min(100, Math.round(pct)));
	const fill = p
		? `<td width="${p}%" height="10" bgcolor="${colour}" style="width:${p}%;height:10px;background-color:${colour};border-radius:6px;font-size:0;line-height:0;">&nbsp;</td>`
		: '';
	const rest =
		p < 100 ? `<td height="10" style="height:10px;font-size:0;line-height:0;">&nbsp;</td>` : '';
	return {
		html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px 0;"><tr><td style="padding:0 0 6px 0;font-family:${FONT};font-size:15px;line-height:20px;color:${C.ink};"><b>${esc(label)}</b> <span style="color:${C.ink2};">${esc(words)}</span></td></tr><tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${MUTED}" style="background-color:${MUTED};border-radius:6px;"><tr>${fill}${rest}</tr></table></td></tr></table>`,
		text: `${label}: ${words}`
	};
}

interface JumpLink {
	icon: string;
	label: string;
	hint: string;
	href: string;
}

/**
 * Two columns of shortcuts into the hub. Each is one tappable card: a single block `<a>` wraps the
 * icon, label and hint, so a tap anywhere on the card opens it (2026-12-03, Nathan).
 */
function jumpTo(links: JumpLink[], origin?: string): Block[] {
	if (!links.length) return [];
	const cell = (l: JumpLink | undefined, n: number) =>
		l
			? `<td class="em-col" width="50%" valign="top" style="width:50%;padding:0 ${n ? '0' : '6px'} 12px ${n ? '6px' : '0'};"><a href="${esc(l.href)}" style="display:block;text-decoration:none;background-color:${SOFT};border:1px solid ${C.hair};border-radius:12px;padding:12px 14px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${origin ? `<td width="46" valign="top" style="width:46px;">${badge(origin, `link-${l.icon}`, 34)}</td>` : ''}<td valign="top"><div style="font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:${C.blue};">${esc(l.label)} &rsaquo;</div><div style="${META}">${esc(l.hint)}</div></td></tr></table></a></td>`
			: '<td class="em-col" width="50%" style="width:50%;"></td>';
	const rows: string[] = [];
	for (let n = 0; n < links.length; n += 2)
		rows.push(`<tr>${cell(links[n], 0)}${cell(links[n + 1], 1)}</tr>`);
	return [
		sectionTitle('Jump to'),
		{
			html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join('')}</table>`,
			text: links.map((l) => `${l.label}: ${l.href}`).join('\n')
		}
	];
}

/** A pale callout for a note (blue), never red. */
const note = (s: string): Block => ({
	html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;"><tr><td bgcolor="#EBF8FE" style="background-color:#EBF8FE;border-left:4px solid ${C.navy};border-radius:8px;padding:12px 16px;font-family:${FONT};font-size:16px;line-height:24px;color:${C.navy};">${esc(s)}</td></tr></table>`,
	text: s
});

const hub = (origin: string | undefined, p: string) => (origin ? `${origin}${p}` : '#');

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
	/** Pinned Team news meant for this person, at most 3, with their links. */
	news?: { title: string; href: string }[];
	/** The Team news page, for "All team news". */
	newsHref?: string;
	/** The hub's address, for pictures and shortcuts; without it they are left out. */
	origin?: string;
}

export function buildWednesday(i: WednesdayInput): EmailPreview {
	const date = monthDay(i.row.date);
	const values = { date, firstName: firstName(i.name ?? '') };
	const blocks: Block[] = [heading(`This Sunday, ${date}`), ...copyParas(i.copy?.intro, values)];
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
	if (i.news?.length) blocks.push(newsList(i.news, i.newsHref));
	if (i.origin) {
		blocks.push(
			...jumpTo(
				[
					{
						icon: 'calendar',
						label: 'My Sundays',
						hint: 'Your next dates and jobs',
						href: hub(i.origin, '/my')
					},
					{
						icon: 'list',
						label: 'Order of service',
						hint: "This Sunday's running order",
						href: hub(i.origin, '/my/this-sunday/order')
					},
					{
						icon: 'team',
						label: 'Open jobs',
						hint: 'Say "I can do this"',
						href: hub(i.origin, '/my#open-jobs')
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
		i.logo
	);
}

// ---------- 2. Friday ----------

export interface FridayInput {
	name: string;
	row: PreviewRow;
	jobs: MyJob[];
	links: PreviewLinks;
	logo?: string;
	copy?: EmailCopy;
	/** The hub's address, for pictures and shortcuts; without it they are left out. */
	origin?: string;
}

/** Null when the person has no job on the row: nobody else gets a Friday reminder. */
export function buildFriday(i: FridayInput): EmailPreview | null {
	if (!i.jobs.length) return null;
	const date = monthDay(i.row.date);
	const values = { date, firstName: firstName(i.name) };
	const blocks: Block[] = [
		heading(`Hi ${firstName(i.name)}, you're on this Sunday`),
		...copyParas(i.copy?.intro, values),
		sundayCard(i.row.date, i.jobs, i.origin)
	];
	if (i.row.note) blocks.push(note(`Note: ${i.row.note}`));
	blocks.push(
		button('Open my checklist', i.links.checklist),
		button("I can't make it", i.links.cant, { quiet: true, follows: true })
	);
	if (i.origin) {
		blocks.push(
			...jumpTo(
				[
					{
						icon: 'list',
						label: 'Order of service',
						hint: 'Every item and its cue',
						href: hub(i.origin, '/my/this-sunday/order')
					},
					{
						icon: 'calendar',
						label: 'This Sunday',
						hint: "Who's on with you",
						href: hub(i.origin, '/my/this-sunday')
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
	blocks.push(...viewLink(i.links.view), ...copyParas(i.copy?.closing, values));
	return shell(
		subjectOf('friday', i.copy, values),
		`${i.jobs.map((j) => j.role).join(' and ')} on ${date}. Your checklist is one tap away.`,
		blocks,
		i.logo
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
		heading(`The Media Team in ${i.month}`),
		...copyParas(i.copy?.intro, values)
	];
	const creativeOnly = i.team === 'creative';
	// A Creative-only reader never gets the AV team's numbers.
	const s = creativeOnly ? null : i.stats;
	const mine = i.sundays.length;
	blocks.push(
		statTiles([
			{
				value: String(mine),
				label: mine === 1 ? 'Sunday for you' : 'Sundays for you',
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
		blocks.push(bar('Team rota', s.fillRate, `${s.fillRate}% of the next eight weeks filled`));
	}
	const slotLine = creativeOnly ? creativeLine(i.creative) : null;
	if (slotLine) blocks.push(para(slotLine));
	if (s) {
		blocks.push({
			...para(
				`${s.onRota} people are on the rota, and ${s.trained} are trained on at least one job.`
			),
			text: `People on the rota: ${s.onRota}\nPeople trained on a job: ${s.trained}`
		});
	}
	if (mine) {
		blocks.push(sectionTitle(`Your Sundays in ${i.month}`));
		for (const d of i.sundays) {
			const text = `${monthDay(d.date)}: ${d.jobs.map((j) => jobLine(j)).join('; ')}`;
			blocks.push(sundayCard(d.date, d.jobs, i.origin, text));
		}
	} else {
		blocks.push(para('You have no Sundays this month.'));
	}
	blocks.push(button('Open My Sundays', i.myUrl));
	if (i.origin) {
		blocks.push(
			...jumpTo(
				[
					{
						icon: 'calendar',
						label: 'Calendar feed',
						hint: 'Your Sundays in your calendar',
						href: hub(i.origin, '/my/calendar')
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
				? 'Your Sundays, and how Photo and Video look.'
				: 'How the team is doing, and your Sundays.',
		blocks,
		i.logo
	);
}
