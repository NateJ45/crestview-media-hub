// The privacy page (/privacy): one `documents` row, kind `privacy`, slug `hub`. Its words are a
// heading and a body of headings, paragraphs and lists, typed into the formatted editor and stored
// as its Markdown ("## " is a heading, "- " a list item, a blank line a new paragraph). No links,
// no HTML: anything else is drawn as plain words. The code default below says what the hub
// actually stores; keep it true when a feature starts keeping something new.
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
	body: `This page says what the Crestview Media & Worship hub keeps about you and why. The hub is the website the team uses for the rota, training and Sunday mornings. It is run by volunteers at the church, not by a company, and it keeps only what the team needs to run Sundays.

## What the hub keeps

- The rota. The rota lives in a church spreadsheet, and the hub keeps a copy so you can see your Sundays: names, the jobs people do, which services suit them, their training and the dates they are away. Each new copy replaces the last. If you say why you are away, the leaders who see your days away can read the reason, and the page says so before you type. A reason you gave before December 19, 2026 stays yours alone, and so does one for anybody under 18. If you say why you can't play or sing on a date, only the worship leaders can read that.
- Your email and your sign-in. You sign in with your email and a code we send you. The hub remembers that you are signed in, along with the browser you used and its network address, which helps us spot anything odd.
- What you do in the hub: saying you will be there, ticking a checklist, lessons and quizzes, faults you report, and a profile if you fill one in. Your phone number and email show to the rest of the team only if you switch that on.
- Pictures of the team, used only once the person in them has agreed, and for anyone under 18, once a parent or guardian has agreed too. Location details are taken out of every picture when it is added.
- Music for the band and choir: charts, lyrics and recordings a worship leader adds. Only signed-in people with a reason to see them can open them, and any location is taken out of a recording or picture when it is added.
- A short record of changes leaders make, so a mistake can be put right. It does not keep email addresses.

## Under 18s

Some of our volunteers are under 18. For them the hub keeps the month they turn 18, never a date of birth. A parent or guardian's name and contact details are kept so we can reach them, and only the leaders can see them. Other volunteers are not told who is under 18, and a young person's full name never appears on a public page or in a caption.

## If you ask to try a Sunday

The form on this site asks for your name, an email or phone number, and the job you are curious about. The leaders see it in the hub and get an email so they can reply. To stop the form being misused, the hub keeps a scrambled code made from your network address, never the address itself.

## What we do not do

- No adverts, and nothing that follows you from one website to another.
- We never sell your details or pass them on. The hub counts how often its features are used, never who used them.
- The only cookies are the ones the hub needs: keeping you signed in, and remembering the look and text size you chose.

## Where it is kept

The hub runs on Cloudflare. On the public pages (not once you sign in), Cloudflare Web Analytics counts page views and how quickly pages load. It sets no cookies and does not record who you are. Its emails are sent from the church's Google account that looks after the rota spreadsheet. The lettering on the pages comes from Google Fonts, so your browser fetches it from Google, as it does on many websites. If you turn on notifications, your phone or browser delivers them through its own notification service.

## Seeing or changing your details

Ask {coordinators}. They can show you what the hub holds about you, put it right, or take you off the rota. You can change your own profile, and who sees your contact details, under My details.

The hub keeps a history of changes rather than deleting things, so mistakes can be undone. If you would like something removed, ask, and we will sort it out with you.

## Changes to this page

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
