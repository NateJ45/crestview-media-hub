// The words coordinators may change in the three short emails (Wednesday, Friday reminder,
// monthly update): the subject line, an opening and a closing. Everything else in an email is
// a fixed live part filled from the rota (your jobs, times, the buttons, Team news) and cannot
// be removed. Each template is a `documents` row (kind `email`, slug = the email), so it has
// drafts, history and "bring this back"; emails use the published copy, or the defaults below
// when there is none. Pure, no bindings.
import type { Meta } from '#lib/server/documents.js';

export const EMAIL_TEMPLATE_KIND = 'email';
export const EMAIL_KINDS = ['wednesday', 'friday', 'monthly'] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];

export const isEmailKind = (v: unknown): v is EmailKind =>
	(EMAIL_KINDS as readonly unknown[]).includes(v);

export const EMAIL_LABELS: Record<EmailKind, string> = {
	wednesday: 'Wednesday',
	friday: 'Friday reminder',
	monthly: 'Monthly update'
};

export const EMAIL_WHEN: Record<EmailKind, string> = {
	wednesday: 'Wednesday, to everyone on the schedule',
	friday: 'Friday, only to people with a job that Sunday',
	monthly: 'The 1st of the month, to everyone on the schedule'
};

export interface EmailCopy {
	subject: string;
	/** Plain text; a blank line starts a new paragraph. May be empty. */
	intro: string;
	closing: string;
	/** A media library id for the picture across the top; empty = the built-in one. */
	hero?: string;
}

export const EMAIL_DEFAULTS: Record<EmailKind, EmailCopy> = {
	wednesday: {
		subject: 'This Sunday, {date}',
		intro: '',
		closing: 'Thanks for being on the team.'
	},
	friday: {
		subject: 'Your jobs this Sunday, {date}',
		intro: '',
		closing: 'Thanks for serving this Sunday.'
	},
	monthly: {
		subject: 'Media & Worship in {month}',
		intro: '',
		closing: 'Thank you for all you give to our Sundays.'
	}
};

/** The words that fill themselves in, with what they say in the editor. */
export const EMAIL_TOKENS: Record<EmailKind, { token: string; means: string }[]> = {
	wednesday: [
		{ token: '{firstName}', means: "the person's first name" },
		{ token: '{date}', means: 'the Sunday, like November 29' }
	],
	friday: [
		{ token: '{firstName}', means: "the person's first name" },
		{ token: '{date}', means: 'the Sunday, like November 29' }
	],
	monthly: [
		{ token: '{firstName}', means: "the person's first name" },
		{ token: '{month}', means: 'the month, like December' }
	]
};

/** The live parts of each email, in order, shown locked in the editor. */
export const EMAIL_FIXED: Record<EmailKind, string[]> = {
	wednesday: [
		'The heading: "This Sunday" and the date',
		'The service times',
		'Their jobs that Sunday, or "You\'re not on this week"',
		'How many jobs still need someone',
		'Team news: up to three pinned items meant for them',
		'The buttons: "I\'ll be there" and "I can\'t make it" (or "See this Sunday")'
	],
	friday: [
		'The heading: "Hi" and their first name',
		'Their jobs, with the room',
		'What time to arrive',
		"The Sunday's note, if there is one",
		'The buttons: "Open my checklist" and "I can\'t make it"'
	],
	monthly: [
		'The heading: "Media & Worship in" and the month',
		'How the team is doing: jobs filled, still open, people on the schedule and trained',
		'Their dates this month',
		'The buttons: "Open My Schedule" and "Subscribe to your Sundays"'
	]
};

export const EMAIL_LIMITS = { subject: 120, text: 1200 };

export function readEmailCopy(kind: EmailKind, meta: Meta | null | undefined): EmailCopy {
	const m = (meta ?? {}) as Record<string, unknown>;
	const d = EMAIL_DEFAULTS[kind];
	const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
	const subject = str(m.subject, d.subject).trim();
	return {
		subject: subject || d.subject,
		intro: str(m.intro, d.intro),
		closing: str(m.closing, d.closing),
		...(typeof m.hero === 'string' && m.hero ? { hero: m.hero } : {})
	};
}

/** Words for the editor when the copy cannot be saved, or null when it is fine. */
export function checkEmailCopy(
	kind: EmailKind,
	c: EmailCopy
): { field: keyof EmailCopy; message: string } | null {
	if (!c.subject.trim()) return { field: 'subject', message: 'The email needs a subject line.' };
	if (c.subject.length > EMAIL_LIMITS.subject)
		return { field: 'subject', message: `Keep the subject under ${EMAIL_LIMITS.subject} letters.` };
	if (/[\r\n]/.test(c.subject.trim()))
		return { field: 'subject', message: 'The subject must be one line.' };
	const known = new Set(EMAIL_TOKENS[kind].map((t) => t.token));
	for (const field of ['subject', 'intro', 'closing'] as const) {
		if (field !== 'subject' && c[field].length > EMAIL_LIMITS.text)
			return { field, message: `Keep this under ${EMAIL_LIMITS.text} letters.` };
		for (const m of c[field].match(/\{[^{}]*\}/g) ?? [])
			if (!known.has(m))
				return {
					field,
					message: `${m} does not fill itself in. Use ${[...known].join(' or ')}, or take out the curly brackets.`
				};
	}
	return null;
}

/** Fills the known words in; anything else is left as written. */
export function fillTokens(text: string, values: Record<string, string>): string {
	return text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
}

/** Paragraphs of a plain-text field (blank lines split them; single line breaks become spaces). */
export function paragraphs(text: string): string[] {
	return text
		.replace(/\r\n?/g, '\n')
		.split(/\n\s*\n/)
		.map((p) => p.replace(/\s+/g, ' ').trim())
		.filter(Boolean);
}
