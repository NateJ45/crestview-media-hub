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

/** Only same-site paths, anchors, http(s) and mailto links; anything else is shown as text. */
export const safeHref = (href: string) => /^(\/|#|https?:\/\/|mailto:)/i.test(href);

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
