// How a parsed guide is laid out on screen, as pure helpers: runs of pictures become one
// gallery, and a callout title that only repeats the callout's label word is dropped.
import type { Block, CalloutVariant } from './types.js';

export const CALLOUT_LABELS: Record<CalloutVariant, string> = {
	tip: 'Tip',
	note: 'Good to know',
	warning: 'Careful',
	fix: 'If this goes wrong'
};

/** The title to show after the label word, or null when it would say the same thing twice. */
export function calloutTitle(variant: CalloutVariant, title: string | null): string | null {
	if (!title) return null;
	const norm = (s: string) =>
		s
			.toLowerCase()
			.replace(/[^a-z0-9 ]+/g, '')
			.trim();
	return norm(title) === norm(CALLOUT_LABELS[variant]) ? null : title;
}

export type LaidOut =
	| { kind: 'block'; block: Block; index: number }
	| { kind: 'gallery'; images: { src: string; alt: string; index: number }[]; index: number };

/**
 * Groups pictures that follow each other into one gallery (a single picture is a gallery of
 * one). Every item keeps the index of its first block, so keys built from it (ticked steps
 * saved on the device) do not move.
 */
export function layoutBlocks(list: Block[]): LaidOut[] {
	const out: LaidOut[] = [];
	for (let i = 0; i < list.length; i++) {
		const b = list[i];
		if (b.t !== 'image') {
			out.push({ kind: 'block', block: b, index: i });
			continue;
		}
		const last = out[out.length - 1];
		if (last?.kind === 'gallery' && last.images[last.images.length - 1].index === i - 1) {
			last.images.push({ src: b.src, alt: b.alt, index: i });
		} else {
			out.push({ kind: 'gallery', images: [{ src: b.src, alt: b.alt, index: i }], index: i });
		}
	}
	return out;
}
