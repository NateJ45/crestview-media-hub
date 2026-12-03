// The coordinators' note (docs/TEAMS-PLAN.md module 4): one short note, one live copy, a
// `documents` row of kind `note` (slug `current`, body = the words, title = the heading). Its
// version stamp is when it was last published, so a new publish is a new version everyone
// reads once. Pure: the server reads and saves (`server/coordinator-note.ts`).
export const NOTE_KIND = 'note';
export const NOTE_SLUG = 'current';
export const NOTE_TITLE_MAX = 80;
export const NOTE_BODY_MAX = 600;
/** The code default is no note at all: nothing is drawn until someone writes one. */
export const NOTE_DEFAULT: LiveNote | null = null;

export interface LiveNote {
	title: string;
	body: string;
	/** The publish time (ISO): the version stamp the "read" mark is compared with. */
	version: string;
}

const HTML_TAG = /<\/?[a-z!][^>]*>/i;
const tidy = (s: string) =>
	s
		.replace(/[ \t]+/g, ' ')
		.replace(/\s*\n\s*/g, '\n')
		.trim();

export interface NoteProblem {
	field: 'title' | 'body';
	message: string;
}

export function validateNote(input: {
	title: string;
	body: string;
}): { ok: true; title: string; body: string } | { ok: false; problems: NoteProblem[] } {
	const title = tidy(input.title).replace(/\n/g, ' ');
	const body = tidy(input.body);
	const problems: NoteProblem[] = [];
	if (!title) problems.push({ field: 'title', message: 'Give the note a short heading.' });
	else if (title.length > NOTE_TITLE_MAX)
		problems.push({
			field: 'title',
			message: `Keep the heading under ${NOTE_TITLE_MAX} characters (it is ${title.length}).`
		});
	else if (HTML_TAG.test(title))
		problems.push({ field: 'title', message: 'Plain words only, no markup.' });
	if (!body) problems.push({ field: 'body', message: 'Write the note itself.' });
	else if (body.length > NOTE_BODY_MAX)
		problems.push({
			field: 'body',
			message: `Keep it under ${NOTE_BODY_MAX} characters, it is a short note (it is ${body.length}).`
		});
	else if (HTML_TAG.test(body))
		problems.push({ field: 'body', message: 'Plain words only, no markup.' });
	return problems.length ? { ok: false, problems } : { ok: true, title, body };
}

/**
 * Does the note open on its own for this person? Once per version: when the stored mark is not
 * this version. The tours off switch keeps it folded (it stays readable).
 */
export function noteOpens(note: LiveNote | null, readVersion: string | null, toursOff: boolean) {
	return !!note && !toursOff && readVersion !== note.version;
}
