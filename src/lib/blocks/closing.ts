// The picture behind the closing form (the Try panel at the foot of every public page).
// A block's own `backdrop` (a library photo or muted clip, `media:<id>`) wins; with none, the
// default below, a picture of church life from the `life-*` set. It is shown only when the
// library says it is public ready (resolvePhoto / resolveVideo), else the plain navy panel.
// The default is not in the stored page, so the loader asks for it through `closingDefaults`,
// never through mediaRefs (which the editor checks on save). DESIGN.md "Closing form".
import type { PageMeta, TryFormBlock } from './types';

export const CLOSING_BACKDROP = 'media:life-sunday-03';

/** The ref a closing form shows behind it: its own, or the default. */
export const backdropRef = (block: Pick<TryFormBlock, 'backdrop'>): string =>
	block.backdrop || CLOSING_BACKDROP;

/** The default refs a page needs fetched: one per closing form with no backdrop of its own. */
export function closingDefaults(meta: PageMeta): { at: string; ref: string }[] {
	const out: { at: string; ref: string }[] = [];
	meta.blocks.forEach((b, i) => {
		if (b.type === 'tryForm' && b.variant === 'closing' && !b.backdrop)
			out.push({ at: `blocks[${i}].backdrop`, ref: CLOSING_BACKDROP });
	});
	return out;
}
