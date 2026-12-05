// Scripture references found in a Sunday's order of worship (docs/CHAT-NEXT-PLAN.md section 6,
// "This Sunday's readings"). Pure: it reads only the headings and short lines the order parser
// already placed under a Reading, Scripture, Lesson or Sermon item, and keeps a reference only when
// `bibleIdOf` can fetch it. Nothing is guessed: a line with no reference gives none.
import { bibleIdOf } from '#lib/bible-ref.js';
import type { ParsedOrder } from '#lib/worship.js';

const REF =
	/\b((?:[1-3]\s)?(?:Song of Solomon|Song of Songs|[A-Z][a-z]+))\s+(\d{1,3})(?::(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?)?/g;

/** References in one line of words, in the order written, each one `bibleIdOf` accepts. */
export function refsIn(line: string): string[] {
	const out: string[] = [];
	for (const m of line.matchAll(REF)) {
		const ref = m[3] ? `${m[1]} ${m[2]}:${m[3]}${m[4] ? `-${m[4]}` : ''}` : `${m[1]} ${m[2]}`;
		if (bibleIdOf(ref)) out.push(ref);
	}
	return out;
}

const WORDY = /SCRIPTURE|READING|LESSON|GOSPEL|EPISTLE|SERMON|MESSAGE|HOMILY|TEXT/i;

/**
 * The readings an order names, reading items first and the sermon text last, no repeats, at most
 * four (a Sunday never needs more, and the pull keeps few references a run).
 */
export function sundayRefs(
	order: Pick<ParsedOrder, 'header' | 'items'> | null | undefined
): string[] {
	if (!order) return [];
	const reads: string[] = [];
	const word: string[] = [];
	for (const it of order.items) {
		const lines = [it.title, ...it.notes].filter(Boolean);
		const into =
			it.kind === 'word' ? word : it.kind === 'read' || WORDY.test(it.heading) ? reads : null;
		if (!into) continue;
		for (const l of lines) into.push(...refsIn(l));
	}
	for (const h of order.header) if (/sermon|text|scripture/i.test(h)) word.push(...refsIn(h));
	return [...new Set([...reads, ...word])].slice(0, 4);
}
