// The privacy page's outline, worked out from its blocks (privacyBlocks in ./privacy.ts): which
// opening paragraph is the gist, a stable id for every heading, and the "On this page" list.
// Pure, so /privacy, the editor's preview and the tests all get the same answer.
//
// The gist is a slot, not invented words: the page's opening paragraph is drawn larger only when
// it comes before the first heading and is short: two sentences at most, GIST_MAX characters at
// most. A longer opening (the built-in words open with three sentences) reads as an ordinary
// paragraph and no gist is drawn. Whoever edits the page
// fills the slot by writing a short first paragraph, in the editor they already use.
import type { PrivacyBlock } from './privacy.js';

/** The longest opening paragraph that is drawn as the gist. */
export const GIST_MAX = 280;
/** The most sentences a gist may have. */
export const GIST_SENTENCES = 2;

/** Is this opening paragraph short enough to be the gist? */
export function isGist(text: string): boolean {
	const sentences = text.split(/[.!?]+(?:\s+|$)/).filter((s) => s.trim()).length;
	return text.length <= GIST_MAX && sentences <= GIST_SENTENCES;
}
/** Fewer headings than this and no "On this page" list is drawn. */
export const CONTENTS_MIN = 3;

export type OutlineBlock = PrivacyBlock & { id?: string; gist?: true };
export interface PrivacyOutline {
	blocks: OutlineBlock[];
	/** One entry per heading, in order; empty when there are fewer than CONTENTS_MIN. */
	contents: { id: string; text: string }[];
}

/** "What the hub keeps" -> "what-the-hub-keeps"; nothing left -> "section". */
export function headingSlug(text: string): string {
	const slug = text
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return slug || 'section';
}

export function privacyOutline(blocks: PrivacyBlock[]): PrivacyOutline {
	const seen = new Map<string, number>();
	const headings: { id: string; text: string }[] = [];
	const out: OutlineBlock[] = blocks.map((b, i) => {
		if (b.kind === 'heading') {
			// "p-" keeps a heading's id clear of the page's own (main, the Dock's sections).
			const base = `p-${headingSlug(b.text)}`;
			const n = (seen.get(base) ?? 0) + 1;
			seen.set(base, n);
			const id = n === 1 ? base : `${base}-${n}`;
			headings.push({ id, text: b.text });
			return { ...b, id };
		}
		if (i === 0 && b.kind === 'para' && isGist(b.text)) return { ...b, gist: true };
		return b;
	});
	return { blocks: out, contents: headings.length >= CONTENTS_MIN ? headings : [] };
}
