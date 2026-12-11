// Inline formatting in block copy: a tiny Markdown subset, [text](href), *em* and **strong**,
// drawn as Svelte elements by InlineText.svelte (never {@html}). Anything else (HTML, code)
// comes through as plain words. The reader is inline-parse.ts (2026-12-11): it reads exactly
// as marked's inline lexer did, without loading marked on every public page.
import { parseInline, type InlineNode } from './inline-parse';

export { inlineHrefs, isExternal, parseInline, safeHref, type InlineNode } from './inline-parse';

/** The words alone, for tests and search. */
export function inlinePlain(src: string): string {
	const walk = (ns: InlineNode[]): string =>
		ns.map((n) => (n.kind === 'text' ? n.text : walk(n.children))).join('');
	return walk(parseInline(src));
}
