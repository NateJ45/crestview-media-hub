// Inline formatting in block copy: a tiny Markdown subset, [text](href), *em* and **strong**,
// read with marked's inline lexer and drawn as Svelte elements by InlineText.svelte (never
// {@html}). Anything else marked finds (HTML, code) comes through as plain text.
import { Lexer, type Token } from 'marked';

export type InlineNode =
	| { kind: 'text'; text: string }
	| { kind: 'strong' | 'em'; children: InlineNode[] }
	| { kind: 'link'; href: string; external: boolean; children: InlineNode[] };

/** Links that leave the hub open in a new tab. */
const isExternal = (href: string) => /^https?:\/\//i.test(href);

/**
 * The only links a block may hold: a same-site path (`/...`, never `//` or `/\`, which a
 * browser reads as another site), an anchor, http(s) or mailto, with no control characters
 * anywhere (browsers drop tabs and line breaks, so `/<tab>/x` is `//x`). validate.ts rejects
 * anything else; InlineText shows an unsafe link as plain words.
 */
export const safeHref = (href: string) =>
	// eslint-disable-next-line no-control-regex
	!/[\u0000-\u001f\u007f]/.test(href) && /^(\/(?![/\\])|#|https?:\/\/|mailto:)/i.test(href);

/** Every link address in inline copy, safe or not (for validation). */
export function inlineHrefs(src: string): string[] {
	const out: string[] = [];
	const walk = (tokens: Token[]) => {
		for (const t of tokens) {
			if (t.type === 'link') out.push(t.href);
			if ('tokens' in t && Array.isArray(t.tokens)) walk(t.tokens);
		}
	};
	walk(Lexer.lexInline(src));
	return out;
}

function convert(tokens: Token[]): InlineNode[] {
	const out: InlineNode[] = [];
	const push = (text: string) => {
		const last = out.at(-1);
		if (last?.kind === 'text') last.text += text;
		else if (text) out.push({ kind: 'text', text });
	};
	for (const t of tokens) {
		const kids = 'tokens' in t && Array.isArray(t.tokens) ? convert(t.tokens) : null;
		if ((t.type === 'strong' || t.type === 'em') && kids)
			out.push({ kind: t.type, children: kids });
		else if (t.type === 'link' && kids && safeHref(t.href))
			out.push({ kind: 'link', href: t.href, external: isExternal(t.href), children: kids });
		else if (kids && t.type !== 'text')
			for (const k of kids) k.kind === 'text' ? push(k.text) : out.push(k);
		else push('text' in t && typeof t.text === 'string' ? t.text : t.raw);
	}
	return out;
}

export function parseInline(src: string): InlineNode[] {
	return convert(Lexer.lexInline(src));
}

/** The words alone, for tests and search. */
export function inlinePlain(src: string): string {
	const walk = (ns: InlineNode[]): string =>
		ns.map((n) => (n.kind === 'text' ? n.text : walk(n.children))).join('');
	return walk(parseInline(src));
}
