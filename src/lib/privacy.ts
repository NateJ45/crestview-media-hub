// The privacy page (/privacy): one `documents` row, kind `privacy`, slug `hub`. Its words are a
// heading and a body of headings, paragraphs and lists, typed into the formatted editor and stored
// as its Markdown ("## " is a heading, "- " a list item, a blank line a new paragraph). No links,
// no HTML: anything else is drawn as plain words. The code default below says what the hub
// actually stores. privacy-tables.spec.ts ties its words to the database: a new table fails there
// until somebody says which words cover it, or that it holds nothing about a person.
//
// The page is public only once a person has published the document (src/lib/server/privacy.ts):
// the code default is never shown to visitors. docs/REFERENCE.md "Privacy page", DESIGN.md "Privacy page".
// Pure: no server imports.
import { blockText, parseWiki } from './editor/markdown.js';
import { CHURCH_TZ } from './service-status.js';

export const PRIVACY_KIND = 'privacy';
export const PRIVACY_SLUG = 'hub';
export const PRIVACY_TITLE_MAX = 80;
export const PRIVACY_BODY_MAX = 20_000;

export interface PrivacyWords {
	title: string;
	body: string;
}

export const DEFAULT_PRIVACY: PrivacyWords = {
	title: 'Privacy',
	body: `This page says what the Crestview Media & Worship hub keeps about you, who can see it and how long it stays. The hub is the website our three volunteer teams use for the schedule (who serves when), training and Sunday mornings.

## What we keep

- Your name, email, jobs and the dates you are away, with a history of who changed what so a mistake can be put right.
- What you do in the hub: saying you will be there, tapping "I'm here", checklists, to-dos, lessons and quizzes, team chat, and any fault or feedback you send.
- Your profile, phone number and picture, if you add them, and how you like the hub set up.
- The emails and notices we send you, and the ones you have turned off.
- Pictures and clips of Sundays and events, with any location taken out, and the music the band and choir use.
- Any safeguarding training you have done, and when it runs out.
- What you send on the Try a Sunday form.
- The browser and network address you sign in from, to spot anything odd. Our public forms keep only a scrambled code made from that address.

## Under 18s

We keep the month a young person turns 18, never a date of birth, and how to reach a parent or guardian. If a parent asks for a child with no email of their own, we link the two.

Other volunteers are not told who is under 18. A young person's full name never appears on a public page or in a caption, and nobody else can read why they are away.

## Who can see it

- Other volunteers see your name and the schedule, and your phone number and email only if you switch that on.
- Leaders also see your email, your training and the dates you are away. If you say why you are away, or why you can't play or sing, only leaders can read it.
- Leaders and pastors can see a guardian's details and what people send on the Try a Sunday form.
- Team chat is seen by the people in that room and by leaders, who can also read a message after it is taken down. Direct messages are private, unless someone in them reports one.
- A picture goes on a public page only with permission on file. For anyone under 18, that means a parent or guardian's.

## Who helps us run it

- Cloudflare runs the hub and holds everything in it, backups included. On public pages it counts visits, never who you are, and checks that a person, not a robot, is filling in a form.
- Resend sends our emails, so your name and email address pass through it. Your phone or browser's own service delivers notifications, if you turn them on.
- Claude, an AI service, reads the words in our guides' pictures so search can find them, and answers questions people ask the hub. A chat helper such as "Catch me up" sends it messages only when someone presses it: each writer's first name and words, with email addresses and phone numbers taken out. It never gets direct messages, or any room a young person can read.
- Giphy gets the words you type to find a GIF. YouTube and Subsplash play our videos. The lettering is from Google Fonts, so your browser or mail app may fetch it from Google.

## How long we keep it

- A sign-in ends 180 days after you last used it, or 12 hours on a shared computer.
- Notices go after 90 days, and the record of phone notifications within six months.
- Most of the rest has no timer. The schedule and its history, team chat and the Try a Sunday form stay until someone asks us to take them out.
- Backups last about six months, so something we take out can stay in one until then.

## What we never do

We never sell your details, and there are no adverts. The only cookies are the ones the hub needs: to sign you in, to show you your own changes, and to remember choices such as the text size.

## How to ask

Ask a leader of your team to show you what the hub holds about you, put it right or take it out. Not on a team? Use the question box on the Try a Sunday form. You can change your profile, and who sees your phone number and email, under My details.

If the hub starts keeping something new, this page will say so. The date at the top shows when it last changed.`
};

export type PrivacyBlock =
	| { kind: 'heading'; text: string }
	| { kind: 'para'; text: string }
	| { kind: 'list'; items: string[] };

/**
 * The body as blocks to draw: headings, paragraphs and lists, in order, as plain text. It is read
 * with the shared editor's own parser, so the editor's escapes ("\@", "\*") come back as the
 * character, and a bold, italic or link that slips in (a paste) is drawn as its words only.
 * Any other block (a table, a quote) reads as a paragraph of its words.
 */
export function privacyBlocks(body: string): PrivacyBlock[] {
	const out: PrivacyBlock[] = [];
	const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
	for (const b of parseWiki(body).blocks) {
		if (b.t === 'heading') {
			const text = squash(blockText(b));
			if (text) out.push({ kind: 'heading', text });
		} else if (b.t === 'list' || b.t === 'steps') {
			const items = b.items.map((it) => squash(it.map(blockText).join(' '))).filter(Boolean);
			if (items.length) out.push({ kind: 'list', items });
		} else {
			const text = squash(blockText(b));
			if (text) out.push({ kind: 'para', text });
		}
	}
	return out;
}

export type PrivacyCheck =
	| { ok: true; words: PrivacyWords }
	| { ok: false; problems: { field: 'title' | 'body'; message: string }[] };

export function validatePrivacy(input: { title: string; body: string }): PrivacyCheck {
	const title = input.title.replace(/\s+/g, ' ').trim();
	const body = input.body.replace(/\r\n?/g, '\n').trim();
	const problems: { field: 'title' | 'body'; message: string }[] = [];
	if (!title) problems.push({ field: 'title', message: 'Give the page a heading.' });
	else if (title.length > PRIVACY_TITLE_MAX)
		problems.push({
			field: 'title',
			message: `Keep the heading under ${PRIVACY_TITLE_MAX} characters.`
		});
	if (!body) problems.push({ field: 'body', message: 'The page needs some words.' });
	else if (body.length > PRIVACY_BODY_MAX)
		problems.push({ field: 'body', message: `Keep it under ${PRIVACY_BODY_MAX} characters.` });
	else if (!privacyBlocks(body).some((b) => b.kind !== 'heading'))
		problems.push({ field: 'body', message: 'Add a paragraph under the headings.' });
	return problems.length ? { ok: false, problems } : { ok: true, words: { title, body } };
}

/** "December 3, 2026", in church time: when the published words last changed. */
export function privacyDate(iso: string): string {
	return new Date(iso).toLocaleDateString('en-US', {
		month: 'long',
		day: 'numeric',
		year: 'numeric',
		timeZone: CHURCH_TZ
	});
}
