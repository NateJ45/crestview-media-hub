// The one email design system (2026-12-08, Nathan: "premium, in light AND dark"): every email the
// hub sends or previews is drawn here. docs/DESIGN.md "Emails", docs/REFERENCE.md "Hub mail".
//
// The look: a soft page, one rounded card at most 600px wide. A navy band across the top holds the
// Media Team logo drawn for dark (white words, blue mark), so it reads the same in light, in dark and
// under Gmail's forced inversion (a background-image keeps the band navy: Gmail never recolours a
// picture). An optional hero photograph runs edge to edge under the band; then a short label, a bold
// title and blocks; a quiet foot inside the card says why the reader gets it; the church's details
// and the "stop these" link sit under the card.
//
// Dark mode: every coloured thing wears a k-* class. `prefers-color-scheme: dark` (Apple Mail,
// iOS Mail, Outlook for Mac, Hey) and Outlook.com's [data-ogsc]/[data-ogsb] get the dark palette
// from one map (DARK); Gmail ignores both and inverts by itself, so the light colours are chosen to
// invert well and white button words wear the Gmail blend fix. Outlook for Windows gets VML buttons.
//
// Rules: tables for layout, inline styles (Gmail keeps only some <style>), every picture has its
// width, height and alt, and sits beside a word; no tracking pixel, no script, no outside font
// but Geist from Google Fonts (Helvetica or Arial when a mail app will not load it). Every builder
// is pure and escapes what it is given.
import { artForLabel } from './email-art.js';
import {
	DEFAULT_JOBS,
	FIRST_JOB_STEM,
	jobName,
	serviceName,
	stemHue,
	stemIcon
} from '#lib/catalog.js';
import type { MyJob } from './team-sundays.js';
import { withAmPm } from '#lib/team.js';

export const CHURCH_NAME = 'Crestview Presbyterian Church';
export const TEAM_NAME = 'Crestview Media & Worship';
export const HUB_NAME = 'Crestview Media & Worship hub';
/** The logo drawn for a dark band (white words, blue mark), 2x and more for retina. */
export const EMAIL_LOGO_PATH = '/email/media-worship-logo-ondark.png';
const LOGO_W = 176;
const LOGO_H = 43;
const ADDRESS = '9463 Cincinnati-Columbus Rd., West Chester, OH 45069';
const PHONE = '513-777-6555';

const FONT = "Geist, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const FONTS_URL =
	'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@500;600&display=swap';

/** Light colours (inline), the hub's navy and blue with soft greys. */
export const MAIL_COLOURS = {
	page: '#EEF2F5',
	card: '#FFFFFF',
	edge: '#DCE5EB',
	hair: '#E6EDF1',
	soft: '#F4F8FA',
	track: '#E3EAEF',
	navy: '#1F3B47',
	band: '#1F3B47',
	blue: '#1B7EAC',
	sky: '#2BA3D6',
	ink: '#16232A',
	ink2: '#4D5E66',
	ink3: '#6A7B83',
	noteBg: '#EBF8FE',
	bandInk: '#B9D7E6'
} as const;
const C = MAIL_COLOURS;

/** The dark palette, by class. One map feeds the media query and Outlook.com's attributes. */
export const DARK = {
	'k-bg': { bg: '#0B1418' },
	'k-card': { bg: '#121D22', border: '#24343B' },
	'k-soft': { bg: '#18262C', border: '#24343B' },
	'k-ink': { color: '#E9EFF2' },
	'k-ink2': { color: '#A9B8BF' },
	'k-ink3': { color: '#8798A0' },
	'k-head': { color: '#E9EFF2' },
	'k-link': { color: '#6CC3EB' },
	'k-hair': { border: '#22323A' },
	'k-track': { bg: '#26363E' },
	'k-note': { bg: '#0F2E3C', color: '#CBE7F5', border: '#6CC3EB' },
	'k-quiet': { bg: '#121D22', color: '#E9EFF2', border: '#8FB7C9' },
	'k-code': { bg: '#18262C', color: '#E9EFF2', border: '#2C3E46' }
} as const satisfies Record<string, { bg?: string; color?: string; border?: string }>;

function darkCss(): string {
	const rule = (sel: string, v: { bg?: string; color?: string; border?: string }) =>
		`${sel}{${v.bg ? `background-color:${v.bg}!important;` : ''}${v.color ? `color:${v.color}!important;` : ''}${v.border ? `border-color:${v.border}!important;` : ''}}`;
	const entries = Object.entries(DARK) as [
		string,
		{ bg?: string; color?: string; border?: string }
	][];
	const media = entries.map(([k, v]) => rule(`.${k}`, v)).join('');
	const ogsc = entries
		.filter(([, v]) => v.color)
		.map(([k, v]) => rule(`[data-ogsc] .${k}`, { color: v.color }))
		.join('');
	const ogsb = entries
		.filter(([, v]) => v.bg || v.border)
		.map(([k, v]) => rule(`[data-ogsb] .${k}`, { bg: v.bg, border: v.border }))
		.join('');
	return `@media (prefers-color-scheme:dark){${media}}\n${ogsc}\n${ogsb}`;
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

export const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** "November 29" */
export function monthDay(iso: string): string {
	return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

export const firstName = (rota: string) => rota.trim().split(/\s+/)[0] || rota;

export const clock = (t: string | null | undefined) => (t ? withAmPm(t) : '');

/** Words shown where a link will be filled in when the email is sent (previews of someone else). */
export const NOT_YET = '(the link is filled in when this is sent)';
const isReal = (href: string | undefined) => !!href && href !== '#';

export interface MailBlock {
	/** Escaped HTML. */
	html: string;
	/** The plain-text version. Empty = leaves nothing in the text part. */
	text: string;
	/** The short label over the title: with one in the body, the band's copy is left off. */
	eyebrow?: boolean;
	/** A button: two in a row sit side by side (stacked on a phone). */
	button?: boolean;
}

const P = `margin:0 0 16px 0;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};`;
const META = `font-family:${FONT};font-size:14px;line-height:20px;color:${C.ink2};`;
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

// ---------- words ----------

/** Short blue label over the title ("SIGN IN", "TRY A SUNDAY"). */
export const eyebrow = (s: string): MailBlock => ({
	html: `<p class="k-link" style="margin:0 0 8px 0;font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${C.blue};">${esc(s)}</p>`,
	text: '',
	eyebrow: true
});

export const title = (s: string): MailBlock => ({
	html: `<h1 class="k-ink" style="margin:0 0 12px 0;font-family:${FONT};font-size:28px;line-height:34px;font-weight:700;letter-spacing:-.015em;color:${C.ink};">${esc(s)}</h1>`,
	text: s
});

/** A section heading inside the email ("Your Sundays in March", "Jump to"). */
export const sectionTitle = (s: string): MailBlock => ({
	html: `<h2 class="k-ink" style="margin:28px 0 12px 0;font-family:${FONT};font-size:18px;line-height:24px;font-weight:700;letter-spacing:-.005em;color:${C.ink};">${esc(s)}</h2>`,
	text: s.toUpperCase()
});

export const para = (s: string, opts: { muted?: boolean } = {}): MailBlock => ({
	html: `<p class="${opts.muted ? 'k-ink2' : 'k-ink'}" style="${P}${opts.muted ? `color:${C.ink2};` : ''}">${esc(s)}</p>`,
	text: s
});

/** "Hello Sam," on its own line: only when the email knows the reader's first name. */
export const greeting = (first: string): MailBlock | null =>
	first.trim() ? para(`Hello ${oneLine(first)},`) : null;

/** Small grey words under a block ("It works once, for 10 minutes."). */
export const caption = (s: string, opts: { center?: boolean } = {}): MailBlock => ({
	html: `<p class="k-ink2" style="margin:2px 0 20px 0;${opts.center ? 'text-align:center;' : ''}font-family:${FONT};font-size:14px;line-height:20px;color:${C.ink2};">${esc(s)}</p>`,
	text: s
});

/** The small reassuring line at the end ("Didn't ask for this? ..."). */
export const fineprint = (s: string): MailBlock => ({
	html: `<p class="k-ink3" style="margin:8px 0 0 0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.ink3};">${esc(s)}</p>`,
	text: s
});

export const bullets = (items: string[]): MailBlock => ({
	html: `<ul class="k-ink" style="margin:0 0 16px 0;padding:0 0 0 22px;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};">${items
		.map((i) => `<li style="margin:0 0 6px 0;">${esc(i)}</li>`)
		.join('')}</ul>`,
	text: items.map((i) => `- ${i}`).join('\n')
});

/** A pale callout (blue, never red): a service note, who an email is for. */
export const note = (s: string): MailBlock => ({
	html: `<table ${TABLE} width="100%" style="margin:0 0 18px 0;"><tr><td class="k-note" bgcolor="${C.noteBg}" style="background-color:${C.noteBg};border-left:4px solid ${C.blue};border-radius:10px;padding:12px 16px;font-family:${FONT};font-size:15px;line-height:22px;color:${C.navy};">${esc(s)}</td></tr></table>`,
	text: s
});

/** Someone's own words, quoted with a blue edge. */
export function quote(label: string, words: string): MailBlock {
	return {
		html: `<p class="k-ink2" style="margin:0 0 8px 0;font-family:${FONT};font-size:14px;line-height:20px;font-weight:500;color:${C.ink2};">${esc(label)}</p><table ${TABLE} width="100%" style="margin:0 0 20px 0;"><tr><td class="k-ink" style="border-left:3px solid ${C.sky};padding:2px 0 2px 16px;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};white-space:pre-wrap;word-break:break-word;">${esc(words)}</td></tr></table>`,
		text: `${label}\n${words}`
	};
}

/** A thin rule, with a word in it when given ("or"). */
export const divider = (word?: string): MailBlock => {
	const rule = `<div class="k-hair" style="border-top:1px solid ${C.hair};font-size:1px;line-height:1px;">&nbsp;</div>`;
	return {
		html: word
			? `<table ${TABLE} width="100%" style="margin:4px 0 18px 0;"><tr><td width="45%" valign="middle">${rule}</td><td align="center" valign="middle" class="k-ink3" style="padding:0 12px;font-family:${FONT};font-size:12px;line-height:16px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:${C.ink3};white-space:nowrap;">${esc(word)}</td><td width="45%" valign="middle">${rule}</td></tr></table>`
			: `<div class="k-hair" style="margin:8px 0 20px 0;border-top:1px solid ${C.hair};font-size:1px;line-height:1px;">&nbsp;</div>`,
		text: word ? `-- ${word} --` : ''
	};
};

// ---------- buttons ----------

/**
 * A bulletproof button: the whole coloured surface is the link (a block `<a>` carrying the
 * padding), full width on a phone (`k-btn`), and a VML rounded rectangle for Outlook on Windows.
 * `quiet` = outlined, for the second choice ("I can't make it"); `follows` = sits just under
 * another button. White words wear the Gmail blend fix so Gmail's dark mode keeps them white.
 */
export function button(
	label: string,
	href: string | undefined,
	opts: { quiet?: boolean; follows?: boolean; arrow?: boolean } = {}
): MailBlock {
	const to = esc(href || '#');
	const bg = opts.quiet ? C.card : C.blue;
	const edge = opts.quiet ? C.navy : C.blue;
	const ink = opts.quiet ? C.navy : '#ffffff';
	const word = `${esc(label)}${opts.arrow ? ' &rarr;' : ''}`;
	const shown = opts.quiet ? word : `<span class="g-scr"><span class="g-dif">${word}</span></span>`;
	// Outlook draws the VML shape instead; its width follows the words.
	const vmlWidth = Math.min(520, Math.max(200, label.length * 10 + 64));
	const vml = `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${to}" style="height:48px;v-text-anchor:middle;width:${vmlWidth}px;" arcsize="25%" strokecolor="${edge}" strokeweight="${opts.quiet ? '2px' : '1px'}" fillcolor="${bg}"><w:anchorlock/><center style="color:${ink};font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${esc(label)}</center></v:roundrect><![endif]-->`;
	const html = `<table ${TABLE} class="k-btn" style="margin:${opts.follows ? '10px' : '22px'} 0 8px 0;"><tr><td align="center">${vml}<!--[if !mso]><!--><table ${TABLE} class="k-btn" width="100%"><tr><td align="center" class="${opts.quiet ? 'k-quiet' : ''}" bgcolor="${bg}" style="background-color:${bg};${opts.quiet ? '' : `background-image:linear-gradient(${C.blue},${C.blue});`}border:${opts.quiet ? 2 : 1}px solid ${edge};border-radius:12px;"><a href="${to}" class="${opts.quiet ? 'k-quiet' : ''}" style="display:block;padding:${opts.quiet ? '12px' : '13px'} 28px;font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:${ink};text-decoration:none;text-align:center;border-radius:12px;">${shown}</a></td></tr></table><!--<![endif]--></td></tr></table>`;
	return { html, text: `${label}: ${isReal(href) ? href : NOT_YET}`, button: true };
}

/** A quiet underlined link on its own line ("View in the hub"). */
export function quietLink(label: string, href: string | undefined): MailBlock {
	return {
		html: `<p style="margin:14px 0 14px 0;font-family:${FONT};font-size:15px;line-height:22px;"><a href="${esc(href || '#')}" class="k-ink2" style="color:${C.ink2};text-decoration:underline;">${esc(label)}</a></p>`,
		text: `${label}: ${isReal(href) ? href : NOT_YET}`
	};
}

// ---------- panels ----------

/** A soft panel around any inner HTML. */
export const panel = (inner: string, pad = '16px 18px') =>
	`<table ${TABLE} width="100%" class="k-soft" bgcolor="${C.soft}" style="margin:6px 0 20px 0;background-color:${C.soft};border:1px solid ${C.hair};border-radius:14px;border-collapse:separate;"><tr><td style="padding:${pad};">${inner}</td></tr></table>`;

/**
 * A one-time code, large and easy to read: three digits, a gap, three digits. The gap is drawn
 * by spacing, not a character, so a long press copies the six digits whole.
 */
export function codeBox(code: string): MailBlock {
	const digits = code.replace(/\s+/g, '');
	const half = Math.ceil(digits.length / 2);
	const span = (s: string, gap: boolean) =>
		`<span style="${gap ? 'padding-right:18px;' : ''}">${esc(s)}</span>`;
	const shown =
		digits.length === 6
			? span(digits.slice(0, half), true) + span(digits.slice(half), false)
			: esc(digits);
	return {
		html: `<table ${TABLE} width="100%" style="margin:8px 0 12px 0;border-collapse:separate;"><tr><td align="center" class="k-code" bgcolor="${C.soft}" style="background-color:${C.soft};border:1px solid ${C.edge};border-radius:16px;padding:22px 16px;font-family:${MONO};font-size:40px;line-height:48px;font-weight:600;letter-spacing:.18em;color:${C.navy};mso-line-height-rule:exactly;">${shown}</td></tr></table>`,
		text: `Your code: ${digits}`
	};
}

/** Label and value rows in a soft panel (a receipt's details). Values keep their line breaks. */
export function details(rows: [string, string][]): MailBlock {
	const tr = rows
		.map(
			([k, v], n) =>
				`<tr><td valign="top" class="k-k k-ink2" style="padding:${n ? '12px' : '0'} 16px 0 0;width:38%;font-family:${FONT};font-size:14px;line-height:22px;font-weight:500;color:${C.ink2};">${esc(k)}</td><td valign="top" class="k-ink" style="padding:${n ? '12px' : '0'} 0 0 0;font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:${C.ink};white-space:pre-wrap;word-break:break-word;">${esc(v)}</td></tr>`
		)
		.join('');
	return {
		html: panel(`<table ${TABLE} width="100%">${tr}</table>`, '18px 20px'),
		text: rows.map(([k, v]) => `${k}: ${v}`).join('\n')
	};
}

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** The navy date tile (weekday, day, month). Navy in both modes, words white. */
function dateTile(iso: string): string {
	const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
	return `<table ${TABLE} width="64" bgcolor="${C.navy}" style="width:64px;background-color:${C.navy};background-image:linear-gradient(${C.navy},${C.navy});border-radius:12px;"><tr><td align="center" style="padding:9px 4px 11px 4px;font-family:${FONT};color:#ffffff;"><div style="font-size:11px;line-height:14px;font-weight:700;letter-spacing:.12em;color:${C.bandInk};">${WEEKDAYS[d.getUTCDay()]}</div><div style="font-size:26px;line-height:32px;font-weight:700;color:#ffffff;"><span class="g-scr"><span class="g-dif">${d.getUTCDate()}</span></span></div><div style="font-size:11px;line-height:14px;font-weight:700;letter-spacing:.12em;color:${C.bandInk};">${MONTHS[d.getUTCMonth()]}</div></td></tr></table>`;
}

/** A hosted badge picture (static/email), or nothing when the email has no origin. */
export function badge(origin: string | undefined, file: string, size = 32): string {
	if (!origin) return '';
	return `<img src="${esc(origin)}/email/${esc(file)}.png" width="${size}" height="${size}" alt="" style="display:block;border:0;width:${size}px;height:${size}px;">`;
}

/**
 * A job's details one to a line (2026-12-03, Nathan: one long line read badly): the service and
 * time, when to arrive, then the room.
 */
export function jobLines(j: MyJob, date?: string): string[] {
	const lines = [
		j.time
			? `${serviceName(j.service, date)}, ${clock(j.time)}${j.also ? ` and ${clock(j.also)}` : ''}`
			: serviceName(j.service, date)
	];
	if (j.arrive) lines.push(`Arrive by ${clock(j.arrive)}`);
	if (j.room) lines.push(j.room);
	// Keep "11:00 am" on one line on a phone.
	return lines.map((l) => l.replace(/ (am|pm)\b/g, ' $1'));
}

/** "Sound, Traditional, 9:30 am" */
export function jobLine(j: MyJob, withRoom = false, date?: string): string {
	const parts = [`${jobName(j.role)}, ${serviceName(j.service, date)}`];
	if (j.time) parts.push(clock(j.time));
	if (withRoom) parts.push(j.room);
	return parts.join(', ');
}

/** The arrive-by words for the plain text version. */
function arriveLines(jobs: MyJob[], date: string): string[] {
	const arrive = jobs.filter((j) => j.arrive);
	if (arrive.length === 1 && jobs.length === 1) return [`Arrive by ${clock(arrive[0].arrive)}.`];
	return arrive.map(
		(j) => `${jobName(j.role)}, ${serviceName(j.service, date)}: arrive by ${clock(j.arrive)}.`
	);
}

/** The date tile and the person's jobs, each with its job badge. */
export function sundayCard(iso: string, jobs: MyJob[], origin?: string, text?: string): MailBlock {
	// Badge and job name share one 32px line so they sit level; the details hang under the name.
	const rows = jobs
		.map((j, n) => {
			const icon = badge(origin, `job-${j.tone}`);
			const lines = jobLines(j, iso)
				.map((l) => `<div class="k-ink2" style="${META}padding-top:2px;">${esc(l)}</div>`)
				.join('');
			const rule = n
				? `<tr><td colspan="${icon ? 2 : 1}" style="padding:12px 0;"><div class="k-hair" style="border-top:1px solid ${C.edge};height:0;font-size:0;line-height:0;">&nbsp;</div></td></tr>`
				: '';
			return `${rule}<tr>${icon ? `<td width="44" valign="top" style="width:44px;">${icon}</td>` : ''}<td valign="top"><div class="k-ink" style="font-family:${FONT};font-size:17px;line-height:32px;font-weight:700;color:${C.ink};">${esc(jobName(j.role))}</div>${lines}</td></tr>`;
		})
		.join('');
	return {
		html: panel(
			`<table ${TABLE} width="100%"><tr><td width="64" valign="top" style="width:64px;">${dateTile(iso)}</td><td valign="top" style="padding-left:18px;"><table ${TABLE} width="100%">${rows}</table></td></tr></table>`,
			'16px'
		),
		text:
			text ??
			[
				monthDay(iso),
				...jobs.map((j) => `- ${jobLine(j, true, iso)}`),
				...arriveLines(jobs, iso)
			].join('\n')
	};
}

/** One job on one Sunday, for the glance grid: first name only, '' = still open. */
export interface GridJob {
	role: string;
	/** 'Traditional', 'Contemporary' or 'Both services'. */
	service: string;
	/** The job badge's colour key (static/email/job-<tone>.png, or what `jobBadge` picks). */
	tone: string;
	who: string;
	/** This is the reader's own job. */
	mine?: boolean;
}

export interface GridDay {
	date: string;
	jobs: GridJob[];
}

/**
 * The badge picture for a job's tone: `job-<tone>` while its first job wears its own colour and
 * icon, else `job-<colour>-<icon>` for what a leader picked (scripts/email-icons.mjs draws both).
 */
export function jobBadge(tone: string): string {
	const first = DEFAULT_JOBS.find((j) => FIRST_JOB_STEM[j.key] === tone);
	const hue = stemHue(tone);
	const icon = stemIcon(tone);
	if (!first || !icon || (hue === tone && icon === first.icon)) return `job-${tone}`;
	return `job-${hue}-${icon}`;
}

const initial = (who: string) => oneLine(who).slice(0, 1).toUpperCase();
const SHORT: Record<string, string> = { Traditional: 'Trad', Contemporary: 'Cont' };

/**
 * Who is on, at a glance: one compact panel for the Sundays, jobs two to a row. Each cell has an
 * initial in a circle, the first name, and the job with its badge and service. The reader's own
 * jobs are tinted ("You"), an open job is dashed and calm (never red). First names only, never a
 * photo: a picture of a person does not go in an email.
 */
export function rotaGrid(days: GridDay[], origin?: string): MailBlock {
	const circle = (inner: string, bg: string, edge: string, ink: string, cls = '', dashed = false) =>
		`<table ${TABLE} width="30"><tr><td width="30" height="30" align="center" class="${cls}" style="width:30px;height:30px;background-color:${bg};border:1px ${dashed ? 'dashed' : 'solid'} ${edge};border-radius:15px;font-family:${FONT};font-size:14px;line-height:28px;font-weight:700;color:${ink};">${inner}</td></tr></table>`;
	const cell = (j: GridJob): string => {
		const open = !j.who;
		const avatar = open
			? circle('+', 'transparent', C.ink3, C.ink3, 'k-ink3', true)
			: j.mine
				? circle(esc(initial(j.who)), C.blue, C.blue, '#ffffff')
				: circle(esc(initial(j.who)), C.card, C.edge, C.navy, 'k-card k-ink');
		const icon = origin
			? `<img src="${esc(origin)}/email/${esc(jobBadge(j.tone))}.png" width="14" height="14" alt="" style="display:inline-block;vertical-align:-2px;margin-right:5px;border:0;width:14px;height:14px;">`
			: '';
		const name = open ? 'Open' : j.mine ? 'You' : esc(oneLine(j.who));
		return `<table ${TABLE} width="100%"><tr><td width="38" valign="middle" style="width:38px;">${avatar}</td><td valign="middle"><div class="${open ? 'k-ink3' : 'k-ink'}" style="font-family:${FONT};font-size:15px;line-height:19px;font-weight:700;color:${open ? C.ink3 : C.ink};">${name}</div><div class="k-ink2" style="font-family:${FONT};font-size:12px;line-height:17px;color:${C.ink2};">${icon}${esc(j.role)}</div></td></tr></table>`;
	};
	const group = (title: string, jobs: GridJob[]): string => {
		const rows: string[] = [];
		for (let i = 0; i < jobs.length; i += 2) {
			const pair = jobs.slice(i, i + 2);
			const tds = pair
				.map(
					(j) =>
						`<td width="50%" valign="top" style="width:50%;padding:0 6px 10px 0;">${cell(j)}</td>`
				)
				.join('');
			rows.push(`<tr>${tds}${pair.length < 2 ? '<td width="50%"></td>' : ''}</tr>`);
		}
		return `<tr><td class="k-ink3 k-hair" style="padding:2px 0 8px 0;font-family:${FONT};font-size:11px;line-height:14px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.ink3};">${esc(title)}</td></tr><tr><td><table ${TABLE} width="100%">${rows.join('')}</table></td></tr>`;
	};
	const block = (d: GridDay): string => {
		const titles = [...new Set(d.jobs.map((j) => j.service))];
		const parts = titles.map((t) =>
			group(
				serviceName(t, d.date),
				d.jobs.filter((j) => j.service === t)
			)
		);
		return `<tr><td class="k-link" style="padding:12px 0 8px 0;font-family:${FONT};font-size:13px;line-height:18px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${C.blue};">${esc(monthDay(d.date))}</td></tr>${parts.join('')}`;
	};
	const label = (j: GridJob) =>
		SHORT[j.service] ? `${serviceName(j.service)} ${jobName(j.role)}` : jobName(j.role);
	return {
		html: panel(
			`<table ${TABLE} width="100%">${days.map(block).join('')}</table>`,
			'4px 16px 6px 16px'
		),
		text: days
			.map((d) =>
				[monthDay(d.date), ...d.jobs.map((j) => `${label(j)}: ${j.who || 'Still open'}`)].join('\n')
			)
			.join('\n\n')
	};
}

export interface EventCardInput {
	date: string;
	/** "18:30" */
	start: string;
	title: string;
	place?: string;
	/** One calm line under the details ("2 spots open", "You have a spot on this one"). */
	status?: string;
	/** Highlights the status line (the reader holds a spot). */
	mine?: boolean;
}

/** A dated card for one event (a shoot): date tile, title, time and place, a status line. */
export function eventCard(e: EventCardInput): MailBlock {
	const when = `${clock(e.start)}${e.place ? `, ${e.place}` : ''}`.replace(/ (am|pm)\b/g, ' $1');
	const status = e.status
		? `<div class="${e.mine ? 'k-link' : 'k-ink2'}" style="font-family:${FONT};font-size:14px;line-height:20px;font-weight:600;padding-top:6px;color:${e.mine ? C.blue : C.ink2};">${esc(e.status)}</div>`
		: '';
	return {
		html: panel(
			`<table ${TABLE} width="100%"><tr><td width="64" valign="top" style="width:64px;">${dateTile(e.date)}</td><td valign="top" style="padding-left:18px;"><div class="k-ink" style="font-family:${FONT};font-size:17px;line-height:24px;font-weight:700;color:${C.ink};">${esc(e.title)}</div><div class="k-ink2" style="${META}padding-top:2px;">${esc(when)}</div>${status}</td></tr></table>`,
			'16px'
		),
		text: [
			e.title,
			`${monthDay(e.date)}, ${clock(e.start)}${e.place ? `, ${e.place}` : ''}`,
			...(e.status ? [e.status] : [])
		].join('\n')
	};
}

/** Up to three numbers, each with its word (and an optional comparison), side by side. */
export function statTiles(
	tiles: { value: string; label: string; sub?: string; text?: string }[]
): MailBlock {
	const w = Math.floor(100 / tiles.length);
	const cells = tiles
		.map(
			(t, n) =>
				`<td width="${w}%" valign="top" style="width:${w}%;padding:0 ${n < tiles.length - 1 ? '8px' : '0'} 0 0;"><table ${TABLE} width="100%" class="k-soft" bgcolor="${C.soft}" style="background-color:${C.soft};border:1px solid ${C.hair};border-radius:12px;border-collapse:separate;"><tr><td class="k-tile" style="padding:14px 16px;"><div class="k-ink" style="font-family:${FONT};font-size:28px;line-height:34px;font-weight:700;letter-spacing:-.02em;color:${C.ink};">${esc(t.value)}</div><div class="k-ink" style="font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:${C.ink};">${esc(t.label)}</div>${t.sub ? `<div class="k-ink2" style="${META}">${esc(t.sub)}</div>` : ''}</td></tr></table></td>`
		)
		.join('');
	return {
		html: `<table ${TABLE} width="100%" style="margin:6px 0 20px 0;"><tr>${cells}</tr></table>`,
		text: tiles
			.map((t) => t.text ?? `${t.label}: ${t.value}${t.sub ? ` (${t.sub})` : ''}`)
			.join('\n')
	};
}

/** One bar: a label, the bar, and the words for the number (never colour alone). */
export function bar(label: string, pct: number, words: string, colour: string = C.blue): MailBlock {
	const p = Math.max(0, Math.min(100, Math.round(pct)));
	const fill = p
		? `<td width="${p}%" height="10" bgcolor="${colour}" style="width:${p}%;height:10px;background-color:${colour};background-image:linear-gradient(${colour},${colour});border-radius:6px;font-size:0;line-height:0;">&nbsp;</td>`
		: '';
	const rest =
		p < 100 ? `<td height="10" style="height:10px;font-size:0;line-height:0;">&nbsp;</td>` : '';
	return {
		html: `<table ${TABLE} width="100%" style="margin:4px 0 18px 0;"><tr><td class="k-ink" style="padding:0 0 6px 0;font-family:${FONT};font-size:15px;line-height:20px;color:${C.ink};"><b>${esc(label)}</b> <span class="k-ink2" style="color:${C.ink2};">${esc(words)}</span></td></tr><tr><td><table ${TABLE} width="100%" class="k-track" bgcolor="${C.track}" style="background-color:${C.track};border-radius:6px;"><tr>${fill}${rest}</tr></table></td></tr></table>`,
		text: `${label}: ${words}`
	};
}

export interface JumpLink {
	icon: string;
	label: string;
	hint: string;
	href: string;
}

/**
 * Two columns of shortcuts into the hub, one column on a phone. Each is one tappable card: a
 * single block `<a>` wraps the icon, label and hint (2026-12-03, Nathan).
 */
export function jumpTo(links: JumpLink[], origin?: string): MailBlock[] {
	if (!links.length) return [];
	const cell = (l: JumpLink | undefined, n: number) =>
		l
			? `<td class="k-col" width="50%" valign="top" style="width:50%;padding:0 ${n ? '0' : '6px'} 12px ${n ? '6px' : '0'};"><a href="${esc(l.href)}" class="k-soft" style="display:block;text-decoration:none;background-color:${C.soft};border:1px solid ${C.hair};border-radius:12px;padding:12px 14px;"><table ${TABLE} width="100%"><tr>${origin ? `<td width="46" valign="top" style="width:46px;">${badge(origin, `link-${l.icon}`, 34)}</td>` : ''}<td valign="top"><div class="k-link" style="font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:${C.blue};">${esc(l.label)} &rsaquo;</div><div class="k-ink2" style="${META}">${esc(l.hint)}</div></td></tr></table></a></td>`
			: '<td class="k-col" width="50%" style="width:50%;"></td>';
	const rows: string[] = [];
	for (let n = 0; n < links.length; n += 2)
		rows.push(`<tr>${cell(links[n], 0)}${cell(links[n + 1], 1)}</tr>`);
	return [
		sectionTitle('Jump to'),
		{
			html: `<table ${TABLE} width="100%">${rows.join('')}</table>`,
			text: links.map((l) => `${l.label}: ${l.href}`).join('\n')
		}
	];
}

/** "Team news" with up to three linked titles, and a quiet link to all of it. */
export function newsList(items: { title: string; href: string }[], allHref?: string): MailBlock {
	const li = items
		.map(
			(n) =>
				`<li style="margin:0 0 6px 0;"><a href="${esc(n.href)}" class="k-link" style="color:${C.blue};text-decoration:underline;">${esc(n.title)}</a></li>`
		)
		.join('');
	const all = allHref
		? `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:15px;line-height:22px;"><a href="${esc(allHref)}" class="k-ink2" style="color:${C.ink2};text-decoration:underline;">All team news</a></p>`
		: '';
	return {
		html: `<div class="k-hair" style="margin:24px 0 0 0;padding:20px 0 0 0;border-top:1px solid ${C.hair};"><h2 class="k-ink" style="margin:0 0 8px 0;font-family:${FONT};font-size:18px;line-height:24px;font-weight:700;color:${C.ink};">Team news</h2><ul class="k-ink" style="margin:0 0 10px 0;padding:0 0 0 22px;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};">${li}</ul>${all}</div>`,
		text: [
			'TEAM NEWS',
			...items.map((n) => `- ${n.title}: ${n.href}`),
			...(allHref ? [`All team news: ${allHref}`] : [])
		].join('\n')
	};
}

/** Links with a line under each ("Photo cheat sheet": the settings to copy), in a soft panel. */
export function linkRows(items: { title: string; note: string; href: string }[]): MailBlock {
	const rows = items
		.map(
			(i, n) =>
				`<tr><td class="${n ? 'k-hair' : ''}" style="padding:${n ? '12px' : '0'} 0 ${n < items.length - 1 ? '12px' : '0'} 0;${n ? `border-top:1px solid ${C.hair};` : ''}"><a href="${esc(i.href)}" class="k-link" style="display:block;font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:${C.blue};text-decoration:underline;">${esc(i.title)}</a><div class="k-ink2" style="${META}padding-top:2px;">${esc(i.note)}</div></td></tr>`
		)
		.join('');
	return {
		html: panel(`<table ${TABLE} width="100%">${rows}</table>`),
		text: items.map((i) => `${i.title}: ${i.href}\n${i.note}`).join('\n')
	};
}

export interface ShotRowsSection {
	/** The heading as written ("Fellowship 4:00"), or '' for shots before any heading. */
	heading: string;
	/** `note`: how to take it and what it is for, the words in brackets. */
	shots: { text: string; note: string; must: boolean }[];
}

/** A shoot's list to print or read on a phone: an empty box to tick, the shot, "Must have". */
export function shotRows(sections: ShotRowsSection[]): MailBlock {
	const box = `<div class="k-code" style="width:16px;height:16px;border:2px solid ${C.ink3};border-radius:4px;font-size:1px;line-height:1px;">&nbsp;</div>`;
	const section = (s: ShotRowsSection) => {
		const head = s.heading
			? `<tr><td colspan="2" class="k-head" style="padding:0 0 4px 0;font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:${C.ink};">${esc(s.heading)}</td></tr>`
			: '';
		const rows = s.shots
			.map(
				(x) =>
					`<tr><td width="32" valign="top" style="width:32px;padding:10px 0 0 0;">${box}</td><td valign="top" class="k-ink" style="padding:8px 0 0 0;font-family:${FONT};font-size:16px;line-height:24px;color:${C.ink};word-break:break-word;">${esc(x.text)}${x.must ? ` <span class="k-link" style="font-size:14px;font-weight:600;color:${C.blue};white-space:nowrap;">Must have</span>` : ''}${x.note ? `<div class="k-ink2" style="${META}padding-top:2px;">${esc(x.note)}</div>` : ''}</td></tr>`
			)
			.join('');
		return panel(`<table ${TABLE} width="100%">${head}${rows}</table>`);
	};
	return {
		html: sections.map(section).join(''),
		text: sections
			.map((s) =>
				[
					...(s.heading ? [s.heading.toUpperCase()] : []),
					...s.shots.map(
						(x) => `[ ] ${x.text}${x.must ? ' (must have)' : ''}${x.note ? `\n    ${x.note}` : ''}`
					)
				].join('\n')
			)
			.join('\n\n')
	};
}

/** Two buttons in a row become one row: side by side, stacked on a phone. */
function pairButtons(blocks: MailBlock[]): string[] {
	const out: string[] = [];
	for (let n = 0; n < blocks.length; n++) {
		const a = blocks[n];
		const b = blocks[n + 1];
		if (!a.button || !b?.button) {
			out.push(a.html);
			continue;
		}
		// A second button drawn to sit under the first takes the first's top space here.
		const second = b.html.replace('margin:10px 0 8px 0;', 'margin:22px 0 8px 0;');
		out.push(
			`<table ${TABLE} class="k-btn"><tr><td class="k-bcol" valign="top" style="padding:0 12px 0 0;">${a.html}</td><td class="k-bcol k-b2" valign="top">${second}</td></tr></table>`
		);
		n++;
	}
	return out;
}

/** Numbered first steps: a circle, a few words and one line each. */
export function steps(items: { title: string; text: string }[]): MailBlock {
	const rows = items
		.map(
			(i, n) =>
				`<tr><td width="44" valign="top" style="width:44px;padding:${n ? '14px' : '0'} 0 0 0;"><table ${TABLE} width="30" bgcolor="${C.navy}" style="width:30px;background-color:${C.navy};background-image:linear-gradient(${C.navy},${C.navy});border-radius:15px;"><tr><td align="center" height="30" style="height:30px;font-family:${FONT};font-size:14px;font-weight:700;color:#ffffff;"><span class="g-scr"><span class="g-dif">${n + 1}</span></span></td></tr></table></td><td valign="top" style="padding:${n ? '14px' : '0'} 0 0 0;"><div class="k-ink" style="font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:${C.ink};padding-top:3px;">${esc(i.title)}</div><div class="k-ink2" style="${META}padding-top:2px;">${esc(i.text)}</div></td></tr>`
		)
		.join('');
	return {
		html: panel(`<table ${TABLE} width="100%">${rows}</table>`, '18px 18px'),
		text: items.map((i, n) => `${n + 1}. ${i.title}: ${i.text}`).join('\n')
	};
}

/** One row of an order of service as an email draws it (order-mail.ts, `sentRows`). */
export interface OrderRowMail {
	section: string;
	start: string;
	length: string;
	title: string;
	key: string;
	who: string;
	notes: { team: string; text: string }[];
}

/**
 * The order of service in a soft panel: section names as small caps labels, then a row per item
 * with its start time on the left, the title and key, and who leads, the length and each team's
 * note in grey under it. The plain text is one line per item.
 */
export function orderRows(rows: OrderRowMail[], foot = ''): MailBlock {
	let last = '';
	const html: string[] = [];
	const text: string[] = [];
	rows.forEach((r, n) => {
		if (r.section && r.section !== last) {
			html.push(
				`<tr><td colspan="2" class="k-ink3" style="padding:${n ? '18px' : '0'} 0 6px 0;font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${C.ink3};">${esc(r.section)}</td></tr>`
			);
			text.push('', r.section.toUpperCase());
			last = r.section;
		}
		const title = `${esc(r.title)}${r.key ? ` <span class="k-ink2" style="font-weight:500;color:${C.ink2};">(${esc(r.key)})</span>` : ''}`;
		const meta = [r.who, r.length].filter(Boolean).map(esc).join(' &middot; ');
		const notes = r.notes
			.map(
				(x) =>
					`<div class="k-ink2" style="${META}padding-top:2px;"><b style="font-weight:600;">${esc(x.team)}:</b> ${esc(x.text)}</div>`
			)
			.join('');
		html.push(
			`<tr><td width="76" valign="top" class="k-ink2" style="width:76px;padding:8px 12px 8px 0;font-family:${MONO};font-size:14px;line-height:22px;color:${C.ink2};white-space:nowrap;border-top:1px solid ${C.hair};">${esc(r.start)}</td><td valign="top" style="padding:8px 0;border-top:1px solid ${C.hair};"><div class="k-ink" style="font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:${C.ink};">${title}</div>${meta ? `<div class="k-ink2" style="${META}padding-top:2px;">${meta}</div>` : ''}${notes}</td></tr>`
		);
		const line = [`${r.start}  ${r.title}${r.key ? ` (${r.key})` : ''}`, r.who, r.length].filter(
			Boolean
		);
		text.push(line.join(' - '));
		for (const x of r.notes) text.push(`    ${x.team}: ${x.text}`);
	});
	if (foot) {
		html.push(
			`<tr><td colspan="2" class="k-ink2" style="padding:12px 0 0 0;border-top:1px solid ${C.hair};${META}">${esc(foot)}</td></tr>`
		);
		text.push('', foot);
	}
	return {
		html: panel(`<table ${TABLE} width="100%">${html.join('')}</table>`, '16px 18px'),
		text: text.join('\n').trim()
	};
}

/** "Know someone who'd enjoy this?": the band above the foot. */
export interface ShareBlock {
	heading: string;
	line: string;
	button: string;
}

const SHARE_SUBJECT = 'Come and try a Sunday?';
const shareBody = (url: string) =>
	`I'm on the media team at Crestview and thought you might enjoy it. You can try one Sunday, no experience needed:\n\n${url}`;

function shareBand(share: ShareBlock, origin: string): MailBlock {
	const url = `${origin}/try`;
	const mailto = `mailto:?subject=${encodeURIComponent(SHARE_SUBJECT)}&body=${encodeURIComponent(shareBody(url))}`;
	const act = button(share.button, mailto, { quiet: true, follows: true });
	return {
		html: `<tr><td class="k-foot k-soft k-hair" bgcolor="${C.soft}" style="padding:24px 40px 22px 40px;background-color:${C.soft};border-top:1px solid ${C.hair};"><div class="k-ink" style="font-family:${FONT};font-size:17px;line-height:24px;font-weight:700;color:${C.ink};">${esc(share.heading)}</div><div class="k-ink2" style="${META}font-size:15px;line-height:22px;padding-top:4px;">${esc(share.line)}</div>${act.html}<div class="k-ink3" style="font-family:${FONT};font-size:13px;line-height:20px;color:${C.ink3};padding-top:4px;word-break:break-all;">${esc(url.replace(/^https?:\/\//, ''))}</div></td></tr>`,
		text: `${share.heading}\n${share.line}\n${url}`
	};
}

// ---------- the whole email ----------

/** A photograph across the top of the card (a library picture that is public-ready, or a static
 *  approved copy). Absolute address, its real size and its words. */
export interface HeroPicture {
	src: string;
	alt: string;
	width: number;
	height: number;
}

export interface MailLayout {
	subject: string;
	/** The grey line mail apps show after the subject. */
	preheader: string;
	/** The hub's address, for the logo, badges and the footer link. Empty = typed wordmark, no link. */
	origin: string;
	blocks: MailBlock[];
	/** Small words at the right of the navy band ("Sign in", "Sunday reminder"). */
	label?: string;
	hero?: HeroPicture | null;
	/** One line inside the card's foot: why this person got it. */
	footNote?: string;
	/** A "stop these emails" page for this person and kind; also sent as List-Unsubscribe. */
	unsubscribe?: string;
	/** Where the logo is fetched from, when not `origin`: a preview inside the hub uses the page's own
	 *  address, so it draws before a deploy and on a machine that cannot reach the live hub. */
	assets?: string;
	/** The person's email settings page ("Manage email settings" in the foot). */
	settings?: string;
	/** Gmail's go-to button beside the subject (schema.org ViewAction, as microdata). */
	action?: { url: string; name: string };
	/** The invite band for team emails (email-share.ts). Needs an origin. */
	share?: ShareBlock | null;
}

/** Shown at 600px; the band and foot keep 40px sides (22px on a phone). */
const WIDTH = 600;

/** The whole email: HTML and its plain-text twin. */
export function layout(m: MailLayout): { html: string; text: string } {
	// The drawing for this kind of email, where no photo leads it: centred, its title under it.
	const art = m.hero || !m.origin ? null : artForLabel(m.label);
	const top = art ? m.blocks.findIndex((b) => b.html.startsWith('<h1')) + 1 : 0;
	const body = [
		art
			? `<table ${TABLE} width="100%"><tr><td align="center" style="padding:0 0 18px 0;text-align:center;"><img src="${esc(m.assets || m.origin)}/email/art-${art}.png" width="96" height="96" alt="" style="display:block;margin:0 auto;border:0;width:96px;height:96px;"></td></tr></table>`
			: '',
		top
			? `<div style="text-align:center;">${m.blocks
					.slice(0, top)
					.map((b) => b.html)
					.join('\n')}</div>`
			: '',
		...pairButtons(m.blocks.slice(top))
	]
		.filter(Boolean)
		.join('\n');
	const share = m.share && m.origin ? shareBand(m.share, m.origin) : null;
	const logo = m.origin
		? `<img src="${esc(m.assets || m.origin)}${EMAIL_LOGO_PATH}" alt="${esc(TEAM_NAME)}" width="${LOGO_W}" height="${LOGO_H}" style="display:block;border:0;width:${LOGO_W}px;height:${LOGO_H}px;">`
		: `<span style="font-family:${FONT};font-size:17px;line-height:24px;font-weight:700;color:#ffffff;"><span class="g-scr"><span class="g-dif">${esc(TEAM_NAME)}</span></span></span>`;
	const label =
		m.label && !m.blocks.some((b) => b.eyebrow)
			? `<td align="right" valign="middle" class="k-hide-sm" style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:${C.bandInk};">${esc(m.label)}</td>`
			: '';
	const hero = m.hero
		? `<tr><td style="padding:0;line-height:0;font-size:0;"><img src="${esc(m.hero.src)}" alt="${esc(m.hero.alt)}" width="${WIDTH}" height="${Math.round((WIDTH * m.hero.height) / Math.max(1, m.hero.width))}" class="k-hero" style="display:block;border:0;width:100%;max-width:${WIDTH}px;height:auto;"></td></tr>`
		: '';
	const hub = m.origin
		? `<a href="${esc(m.origin)}" class="k-ink2" style="color:${C.ink2};text-decoration:underline;">Open the hub</a>`
		: '';
	const stop = m.unsubscribe
		? `<a href="${esc(m.unsubscribe)}" class="k-ink2" style="color:${C.ink2};text-decoration:underline;">Stop these emails</a>`
		: '';
	const manage = m.settings
		? `<a href="${esc(m.settings)}" class="k-ink2" style="color:${C.ink2};text-decoration:underline;">Manage email settings</a>`
		: '';
	const links = [hub, manage, stop].filter(Boolean).join(' &nbsp;&middot;&nbsp; ');
	const foot = `${m.footNote ? `<div style="padding-bottom:${links ? '6px' : '0'};">${esc(m.footNote)}</div>` : ''}${links ? `<div>${links}</div>` : ''}`;
	// Written as our own links, so a mail app does not turn them blue and underlined.
	const quiet = (href: string, words: string) =>
		`<a href="${esc(href)}" class="k-ink3" style="color:${C.ink3};text-decoration:none;">${esc(words)}</a>`;
	const schema = m.action
		? `<div itemscope itemtype="http://schema.org/EmailMessage" style="display:none;max-height:0;overflow:hidden;mso-hide:all;"><div itemprop="potentialAction" itemscope itemtype="http://schema.org/ViewAction"><link itemprop="target" href="${esc(m.action.url)}"><link itemprop="url" href="${esc(m.action.url)}"><meta itemprop="name" content="${esc(m.action.name)}"></div><meta itemprop="description" content="${esc(m.preheader)}"></div>`
		: '';
	// A long run of invisible characters after the preheader keeps mail apps from pulling body
	// words into the preview line. Gmail's line is about 200 characters and it counts the hidden
	// ones, so the run alone has to be longer than that: at 150 a short preheader was followed by a
	// gap and then the top of the email ("Thank you Thank you for", 2026-12-20).
	const pad = '&#847;&zwnj;&nbsp;'.repeat(100);
	const html = `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(m.subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<link href="${FONTS_URL}" rel="stylesheet">
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
body{margin:0!important;padding:0!important;width:100%!important;}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;}
u+.body .g-scr{background:#000;mix-blend-mode:screen;}
u+.body .g-dif{background:#000;mix-blend-mode:difference;}
@media (max-width:620px){
.k-outer{padding:12px 6px 24px 6px!important;}
.k-pad{padding:28px 22px 24px 22px!important;}
.k-band{padding:18px 22px!important;}
.k-foot{padding:18px 22px 22px 22px!important;}
.k-btn{width:100%!important;}
.k-bcol{display:block!important;width:100%!important;padding:0!important;}
.k-b2 table.k-btn{margin-top:2px!important;}
.k-k{width:42%!important;}
.k-tile{padding:12px 10px!important;}
.k-col{display:block!important;width:100%!important;padding:0 0 10px 0!important;}
.k-hide-sm{display:none!important;}
}
${darkCss()}
</style>
<!--[if mso]><style>td,th,div,p,a,h1,h2,span{font-family:Arial,sans-serif!important;}</style><![endif]-->
</head>
<body class="body k-bg" bgcolor="${C.page}" style="margin:0;padding:0;background-color:${C.page};-webkit-text-size-adjust:100%;">
${schema}<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${C.page};">${esc(m.preheader)}${pad}</div>
<table ${TABLE} width="100%" class="k-bg" bgcolor="${C.page}" style="background-color:${C.page};">
<tr><td align="center" class="k-outer" style="padding:28px 12px 40px 12px;">
<!--[if mso]><table ${TABLE} width="${WIDTH}" align="center"><tr><td><![endif]-->
<table ${TABLE} width="100%" style="max-width:${WIDTH}px;width:100%;">
<tr><td class="k-card" bgcolor="${C.card}" style="background-color:${C.card};border:1px solid ${C.edge};border-radius:20px;overflow:hidden;">
<table ${TABLE} width="100%">
<tr><td class="k-band" bgcolor="${C.band}" style="padding:22px 40px;background-color:${C.band};background-image:linear-gradient(120deg,${C.band},#22495A);border-radius:19px 19px 0 0;"><table ${TABLE} width="100%"><tr><td valign="middle">${logo}</td>${label}</tr></table></td></tr>
${hero}
<tr><td class="k-pad k-ink" style="padding:36px 40px 30px 40px;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};">
${body}
</td></tr>
${share ? share.html : ''}
${foot ? `<tr><td class="k-foot k-hair k-ink3" style="padding:18px 40px 24px 40px;border-top:1px solid ${C.hair};font-family:${FONT};font-size:13px;line-height:20px;color:${C.ink3};">${foot}</td></tr>` : ''}
</table>
</td></tr>
<tr><td align="center" class="k-ink3" style="padding:22px 24px 0 24px;font-family:${FONT};font-size:13px;line-height:20px;color:${C.ink3};"><span class="k-ink2" style="font-weight:600;color:${C.ink2};">${esc(CHURCH_NAME)}</span><br>${quiet(`https://maps.google.com/?q=${encodeURIComponent(ADDRESS)}`, ADDRESS)} &middot; ${quiet(`tel:+1${PHONE.replace(/\D/g, '')}`, PHONE)}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
	const text = [
		...m.blocks.map((b) => b.text).filter(Boolean),
		...(share ? [share.text] : []),
		[
			'--',
			...(m.footNote ? [m.footNote] : []),
			`Sent by the ${HUB_NAME}${m.origin ? `, ${m.origin}` : ''}`,
			...(m.settings ? [`Manage email settings: ${m.settings}`] : []),
			...(m.unsubscribe ? [`Stop these emails: ${m.unsubscribe}`] : []),
			`${CHURCH_NAME}, ${ADDRESS}`
		].join('\n')
	].join('\n\n');
	return { html, text };
}
