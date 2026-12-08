// The look of every email the hub sends itself (2026-12-08, Nathan: "surpass the old Gmail
// ones"): docs/REFERENCE.md "Hub mail", "How the hub's emails look". One white card on a soft
// page, a thin brand band across its top, the Media Team logo, a short label over a bold title,
// then blocks; a quiet footer inside the card and the church's details under it.
//
// Rules: tables for layout (Outlook), inline styles only (Gmail drops most <style>), every
// picture beside a word, no tracking pixel, no outside script. Light only: the logo is drawn for
// white. Geist when the reader's mail app loads web fonts, Helvetica or Arial when it does not.
// Builders here are pure and escape everything they are given.
import { CHURCH_NAME, EMAIL_LOGO_PATH, TEAM_NAME, esc } from './email-previews.js';

const FONT = "Geist, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const FONTS_URL =
	'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@500;600&display=swap';
const ADDRESS = '9463 Cincinnati-Columbus Rd., West Chester, OH 45069';
const PHONE = '513-777-6555';

/** The palette: the hub's navy and blue, soft greys for the page and panels. */
export const MAIL_COLOURS = {
	page: '#EEF2F5',
	card: '#FFFFFF',
	edge: '#DCE5EB',
	hair: '#E6EDF1',
	soft: '#F4F8FA',
	navy: '#1F3B47',
	blue: '#1B7EAC',
	sky: '#2BA3D6',
	ink: '#16232A',
	ink2: '#4D5E66',
	ink3: '#73848C'
} as const;
const C = MAIL_COLOURS;

export interface MailBlock {
	/** Escaped HTML. */
	html: string;
	/** The plain-text version. Empty = leaves nothing in the text part. */
	text: string;
}

const P = `margin:0 0 16px 0;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};`;

/** Short blue label over the title ("SIGN IN", "TRY A SUNDAY"). */
export const eyebrow = (s: string): MailBlock => ({
	html: `<p style="margin:0 0 8px 0;font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${C.blue};">${esc(s)}</p>`,
	text: ''
});

export const title = (s: string): MailBlock => ({
	html: `<h1 style="margin:0 0 12px 0;font-family:${FONT};font-size:26px;line-height:32px;font-weight:700;letter-spacing:-.01em;color:${C.ink};">${esc(s)}</h1>`,
	text: s
});

export const para = (s: string, opts: { muted?: boolean } = {}): MailBlock => ({
	html: `<p style="${P}${opts.muted ? `color:${C.ink2};` : ''}">${esc(s)}</p>`,
	text: s
});

/** Small grey words under a block ("It works once, for 10 minutes."). */
export const caption = (s: string, opts: { center?: boolean } = {}): MailBlock => ({
	html: `<p style="margin:-6px 0 20px 0;${opts.center ? 'text-align:center;' : ''}font-family:${FONT};font-size:14px;line-height:20px;color:${C.ink2};">${esc(s)}</p>`,
	text: s
});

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
		html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px 0;border-collapse:separate;"><tr><td align="center" bgcolor="${C.soft}" style="background-color:${C.soft};border:1px solid ${C.edge};border-radius:16px;padding:22px 16px;font-family:${MONO};font-size:40px;line-height:48px;font-weight:600;letter-spacing:.18em;color:${C.navy};mso-line-height-rule:exactly;">${shown}</td></tr></table>`,
		text: `Your code: ${digits}`
	};
}

/** The main button: the whole coloured surface is the link. Full width on a phone. */
export function button(label: string, href: string): MailBlock {
	return {
		html: `<table role="presentation" class="km-btn" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px 0;"><tr><td align="center" bgcolor="${C.blue}" style="background-color:${C.blue};border-radius:12px;"><a href="${esc(href)}" style="display:block;padding:14px 30px;font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:#ffffff;text-decoration:none;text-align:center;border-radius:12px;">${esc(label)} &rarr;</a></td></tr></table>`,
		text: `${label}: ${href}`
	};
}

/** A thin rule with a word in it ("or"). */
export const divider = (word?: string): MailBlock => ({
	html: word
		? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px 0;"><tr><td width="45%" valign="middle"><div style="border-top:1px solid ${C.hair};font-size:1px;line-height:1px;">&nbsp;</div></td><td align="center" valign="middle" style="padding:0 12px;font-family:${FONT};font-size:12px;line-height:16px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:${C.ink3};white-space:nowrap;">${esc(word)}</td><td width="45%" valign="middle"><div style="border-top:1px solid ${C.hair};font-size:1px;line-height:1px;">&nbsp;</div></td></tr></table>`
		: `<div style="margin:8px 0 20px 0;border-top:1px solid ${C.hair};font-size:1px;line-height:1px;">&nbsp;</div>`,
	text: word ? `-- ${word} --` : ''
});

/** Label and value rows in a soft panel. Values keep their line breaks. */
export function details(rows: [string, string][]): MailBlock {
	const tr = rows
		.map(
			([k, v], n) =>
				`<tr><td valign="top" class="km-k" style="padding:${n ? '12px' : '0'} 16px 0 0;width:38%;font-family:${FONT};font-size:14px;line-height:22px;font-weight:500;color:${C.ink2};">${esc(k)}</td><td valign="top" style="padding:${n ? '12px' : '0'} 0 0 0;font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:${C.ink};white-space:pre-wrap;word-break:break-word;">${esc(v)}</td></tr>`
		)
		.join('');
	return {
		html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.soft}" style="margin:6px 0 20px 0;background-color:${C.soft};border:1px solid ${C.hair};border-radius:14px;border-collapse:separate;"><tr><td style="padding:18px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${tr}</table></td></tr></table>`,
		text: rows.map(([k, v]) => `${k}: ${v}`).join('\n')
	};
}

/** Someone's own words, quoted with a blue edge. */
export function quote(label: string, words: string): MailBlock {
	return {
		html: `<p style="margin:0 0 8px 0;font-family:${FONT};font-size:14px;line-height:20px;font-weight:500;color:${C.ink2};">${esc(label)}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;"><tr><td style="border-left:3px solid ${C.sky};padding:2px 0 2px 16px;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};white-space:pre-wrap;word-break:break-word;">${esc(words)}</td></tr></table>`,
		text: `${label}\n${words}`
	};
}

/** The small reassuring line at the end ("Didn't ask for this? ..."). */
export const fineprint = (s: string): MailBlock => ({
	html: `<p style="margin:8px 0 0 0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.ink3};">${esc(s)}</p>`,
	text: s
});

export interface MailLayout {
	subject: string;
	/** The grey line mail apps show after the subject. */
	preheader: string;
	/** The hub's address, for the logo and the footer link. Empty = no logo picture, no link. */
	origin: string;
	blocks: MailBlock[];
	/** One line inside the card's foot, e.g. why this person got it. */
	footNote?: string;
}

/** The whole email: HTML and its plain-text twin. */
export function layout(m: MailLayout): { html: string; text: string } {
	const body = m.blocks.map((b) => b.html).join('\n');
	const logo = m.origin
		? `<img src="${esc(m.origin)}${EMAIL_LOGO_PATH}" alt="${esc(TEAM_NAME)}" width="168" style="display:block;border:0;width:168px;height:auto;">`
		: `<span style="font-family:${FONT};font-size:16px;font-weight:700;color:${C.navy};">${esc(TEAM_NAME)}</span>`;
	const hub = m.origin
		? `<a href="${esc(m.origin)}" style="color:${C.ink2};text-decoration:underline;">${esc(m.origin.replace(/^https?:\/\//, ''))}</a>`
		: 'the Media hub';
	const foot = `${m.footNote ? `${esc(m.footNote)}<br>` : ''}Sent by the Crestview Media hub, ${hub}`;
	// A long run of invisible characters after the preheader keeps mail apps from pulling body
	// words into the preview line.
	const pad = '&#847;&zwnj;&nbsp;'.repeat(60);
	const html = `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(m.subject)}</title>
<link href="${FONTS_URL}" rel="stylesheet">
<style>
:root { color-scheme: light; supported-color-schemes: light; }
body { margin: 0 !important; padding: 0 !important; width: 100% !important; }
a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; }
@media (max-width: 620px) {
  .km-outer { padding: 16px 8px 28px 8px !important; }
  .km-pad { padding: 28px 22px 26px 22px !important; }
  .km-head { padding: 22px 22px 0 22px !important; }
  .km-foot { padding: 18px 22px 22px 22px !important; }
  .km-btn { width: 100% !important; }
  .km-k { width: 42% !important; }
}
</style>
<!--[if mso]><style>td,th,div,p,a,h1,span{font-family:Arial,sans-serif !important;}</style><![endif]-->
</head>
<body bgcolor="${C.page}" style="margin:0;padding:0;background-color:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${C.page};">${esc(m.preheader)}${pad}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background-color:${C.page};">
<tr><td align="center" class="km-outer" style="padding:32px 12px 40px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;">
<tr><td bgcolor="${C.card}" style="background-color:${C.card};border:1px solid ${C.edge};border-radius:20px;overflow:hidden;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td height="5" bgcolor="${C.blue}" style="height:5px;font-size:1px;line-height:1px;background-color:${C.blue};background-image:linear-gradient(90deg,${C.navy},${C.blue} 55%,${C.sky});border-radius:20px 20px 0 0;">&nbsp;</td></tr>
<tr><td class="km-head" style="padding:28px 40px 0 40px;">${logo}</td></tr>
<tr><td class="km-pad" style="padding:28px 40px 30px 40px;font-family:${FONT};font-size:16px;line-height:26px;color:${C.ink};">
${body}
</td></tr>
<tr><td class="km-foot" style="padding:18px 40px 24px 40px;border-top:1px solid ${C.hair};font-family:${FONT};font-size:13px;line-height:20px;color:${C.ink3};">${foot}</td></tr>
</table>
</td></tr>
<tr><td align="center" style="padding:22px 24px 0 24px;font-family:${FONT};font-size:13px;line-height:20px;color:${C.ink3};"><span style="font-weight:600;color:${C.ink2};">${esc(CHURCH_NAME)}</span><br>${esc(ADDRESS)} &middot; ${esc(PHONE)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
	const text = [
		...m.blocks.map((b) => b.text).filter(Boolean),
		`--\n${m.footNote ? `${m.footNote}\n` : ''}Sent by the Crestview Media hub${m.origin ? `, ${m.origin}` : ''}\n${CHURCH_NAME}, ${ADDRESS}`
	].join('\n\n');
	return { html, text };
}
