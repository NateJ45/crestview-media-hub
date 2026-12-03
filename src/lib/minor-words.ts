// The words on the under-18 card that are not the hub's own wiring: the "Still to add" line
// and the one plain sentence under each consent switch. Pure, so the rules are tested.
//
// Never values: the line names FIELDS ("guardian phone or email"), never a name, a number or an
// address, and nothing here takes a guardian's details, only whether each is on file.
import type { Answer } from './minors.js';

// ---------- "Still to add" ----------

export type GapKey = 'guardian-name' | 'guardian-contact' | 'website-consent' | 'social-consent';
export interface Gap {
	key: GapKey;
	/** The phrase in the line, as a noun phrase ("guardian phone or email"). */
	words: string;
	/** The id of the field that fixes it (a `Field` id in MinorCard). */
	fieldId: string;
}

/**
 * What the card still lacks, in the order a person would fix it. Guardian contact is "phone or
 * email" (either one is enough). Website and social consent matter because pictures are held
 * back without them; team-area consent is not listed (a picture shows there unless it was
 * answered no) and nor is contact sharing (it stays locked off, which is a safe answer).
 * "Not agreed" is recorded, so it is not a gap: only a blank answer is.
 */
export function stillToAdd(input: {
	guardianName: boolean;
	guardianPhoneOrEmail: boolean;
	website: Answer;
	social: Answer;
}): Gap[] {
	const gaps: Gap[] = [];
	if (!input.guardianName)
		gaps.push({ key: 'guardian-name', words: 'guardian name', fieldId: 'g-name' });
	if (!input.guardianPhoneOrEmail)
		gaps.push({
			key: 'guardian-contact',
			words: 'guardian phone or email',
			fieldId: 'g-phone'
		});
	if (input.website === null)
		gaps.push({
			key: 'website-consent',
			words: 'website consent not recorded',
			fieldId: 'c-web'
		});
	if (input.social === null)
		gaps.push({
			key: 'social-consent',
			words: 'social media consent not recorded',
			fieldId: 'c-social'
		});
	return gaps;
}

/** "Still to add: guardian phone or email; website consent not recorded", or '' when complete. */
export const stillToAddText = (gaps: readonly Gap[]): string =>
	gaps.length ? `Still to add: ${gaps.map((g) => g.words).join('; ')}` : '';

// ---------- one sentence under each consent switch ----------

export type ConsentSentenceKey = 'team' | 'website' | 'social' | 'sharing';
export type ConsentSentences = Record<ConsentSentenceKey, string>;

/** The `documents` row an editor will use (kind and slug), read by `mergeConsentSentences`. */
export const CONSENT_SENTENCES_KIND = 'minor-words';
export const CONSENT_SENTENCES_SLUG = 'consent';
export const SENTENCE_MAX = 300;

// DRAFT wording for Nathan to edit. These say only what the hub does with each answer; they are
// not the church's policy and must not be reworded as if they were.
export const CONSENT_SENTENCE_DEFAULTS: ConsentSentences = {
	team: 'Agreed or not recorded: the hub may show their picture in the team area. Not agreed: it does not.',
	website:
		'Agreed: a picture with them in it may appear on the public pages once it is marked ready. Not agreed or not recorded: it is held back, and its words cannot name them.',
	social:
		'Agreed: the social desk may move a post with their picture on to Ready, together with website consent. Not agreed or not recorded: that post stays in Being made. The hub never posts anything itself.',
	sharing:
		'Agreed: they may choose to share their email or phone in the team directory. Not agreed or not recorded: their contact details stay hidden and locked.'
};

const KEYS: ConsentSentenceKey[] = ['team', 'website', 'social', 'sharing'];

/**
 * The published document's meta over the draft defaults, field by field: anything missing, not
 * text, blank or too long falls back, so a half-saved document never empties the card.
 */
export function mergeConsentSentences(meta: unknown): ConsentSentences {
	const m =
		meta && typeof meta === 'object' && !Array.isArray(meta)
			? (meta as Record<string, unknown>)
			: {};
	const out = { ...CONSENT_SENTENCE_DEFAULTS };
	for (const k of KEYS) {
		const v = m[k];
		if (typeof v === 'string' && v.trim() && v.trim().length <= SENTENCE_MAX) out[k] = v.trim();
	}
	return out;
}

export const CONSENT_SENTENCE_LABELS: Record<ConsentSentenceKey, string> = {
	team: 'Under "Photos: team area"',
	website: 'Under "Photos: church website"',
	social: 'Under "Photos: social media"',
	sharing: 'Under "Share contact details"'
};

/** What the editor sent: each sentence trimmed, 1 to SENTENCE_MAX characters, or a problem by field. */
export function validateConsentSentences(
	input: Record<string, unknown>
):
	| { ok: true; sentences: ConsentSentences }
	| { ok: false; problems: { field: string; message: string }[] } {
	const problems: { field: string; message: string }[] = [];
	const out = { ...CONSENT_SENTENCE_DEFAULTS };
	for (const k of KEYS) {
		const v = typeof input[k] === 'string' ? (input[k] as string).trim() : '';
		if (!v) problems.push({ field: k, message: 'Write a sentence for this switch.' });
		else if (v.length > SENTENCE_MAX)
			problems.push({ field: k, message: `Keep it under ${SENTENCE_MAX} characters.` });
		else out[k] = v;
	}
	return problems.length ? { ok: false, problems } : { ok: true, sentences: out };
}
