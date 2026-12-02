// Round 2: an openRoles "line" placed right after a questions (steps faq) block is drawn
// under the questions' heading instead of on its own. This finds those pairs: faq id to its
// line. Hidden blocks are skipped, so a hidden block between them does not break the pair.
import type { Block, OpenRolesBlock } from './types';

export function faqLines(blocks: readonly Block[]): Map<string, OpenRolesBlock> {
	const out = new Map<string, OpenRolesBlock>();
	let prev: Block | undefined;
	for (const b of blocks) {
		if (b.hidden) continue;
		if (
			b.type === 'openRoles' &&
			b.variant === 'line' &&
			prev?.type === 'steps' &&
			prev.variant === 'faq'
		)
			out.set(prev.id, b);
		prev = b;
	}
	return out;
}
