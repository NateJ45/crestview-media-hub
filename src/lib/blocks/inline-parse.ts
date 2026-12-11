// The inline Markdown reader for block copy, without marked (2026-12-11): marked was 16 KB
// gzipped on every public page for links, *em* and **strong**. It follows the same rules as
// marked's inline lexer with GFM (CommonMark emphasis, `code`, \escapes, <autolinks>, bare
// http(s)://, www. and email links, ~del~, hard breaks, raw HTML kept as words), and
// inline-parse.spec.ts holds it to marked's own output, so a page reads the same either way.
// The result is InlineNode[] (inline.ts): words, em, strong and links only; everything else
// is words.

export type InlineNode =
	| { kind: 'text'; text: string }
	| { kind: 'strong' | 'em'; children: InlineNode[] }
	| { kind: 'link'; href: string; external: boolean; children: InlineNode[] };

const PUNCT = /[!-/:-@[-`{-~\p{P}\p{S}]/u;
const SPACE = /[\s\p{Zs}]/u;
const ASCII_PUNCT = /[!-/:-@[-`{-~]/;

/** Links that leave the hub open in a new tab. */
export const isExternal = (href: string) => /^https?:\/\//i.test(href);

/**
 * The only links a block may hold: a same-site path (`/...`, never `//` or `/\`, which a
 * browser reads as another site), an anchor, http(s) or mailto, with no control characters
 * anywhere (browsers drop tabs and line breaks, so `/<tab>/x` is `//x`). validate.ts rejects
 * anything else; InlineText shows an unsafe link as plain words.
 */
export const safeHref = (href: string) =>
	// eslint-disable-next-line no-control-regex
	!/[\u0000-\u001f\u007f]/.test(href) && /^(\/(?![/\\])|#|https?:\/\/|mailto:)/i.test(href);

// What the reader builds before emphasis is resolved.
type Item =
	| { t: 'text'; text: string }
	| { t: 'node'; node: Piece }
	| {
			t: 'delim';
			ch: '*' | '_' | '~';
			len: number;
			open: boolean;
			close: boolean;
			orig: number;
	  };

// A resolved piece: a node of ours, or a link with any href (checked when converted).
type Piece =
	| { kind: 'text'; text: string }
	| { kind: 'strong' | 'em' | 'del' | 'image'; children: Piece[] }
	| { kind: 'link'; href: string; children: Piece[] };

const EMAIL = /^[A-Za-z0-9._+-]+@[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/;
// marked's GFM `_backpedal`: what a bare address keeps once trailing punctuation is dropped.
const BACKPEDAL = /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/;
const URL_START = /^(?:(?:https?|ftp):\/\/|www\.)(?:[a-zA-Z0-9-]+\.?)+[^\s<]*/i;
const AUTOLINK =
	/^<([a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s\x00-\x1f<>]*|[a-zA-Z0-9.!#$%&'*+/=?_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)>/;
const HTML_TAG =
	/^(?:<[a-zA-Z][\w-]*(?:\s+[a-zA-Z_:][\w.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|<\/[a-zA-Z][\w-]*\s*>|<!--(?:-?>|[\s\S]*?(?:-->|$))|<\?[\s\S]*?\?>|<![a-zA-Z]+\s[\s\S]*?>|<!\[CDATA\[[\s\S]*?\]\]>)/;

/** A bare web address as marked's GFM reads it: trailing punctuation and spare `)` stay out. */
function bareUrl(src: string): string | null {
	const m = URL_START.exec(src);
	if (!m) return null;
	let url = m[0];
	let prev: string;
	do {
		prev = url;
		url = BACKPEDAL.exec(url)?.[0] ?? '';
	} while (url !== prev);
	return url;
}

/** `](dest "title")` after a link's text: the destination and how far it reaches, or null. */
function linkTail(src: string, at: number): { href: string; end: number } | null {
	if (src[at] !== '(') return null;
	let i = at + 1;
	while (src[i] === ' ' || src[i] === '\t' || src[i] === '\n') i++;
	let href = '';
	if (src[i] === '<') {
		const close = src.indexOf('>', i);
		if (close < 0 || /[\n<]/.test(src.slice(i + 1, close))) return null;
		href = src.slice(i + 1, close);
		i = close + 1;
	} else {
		let depth = 0;
		const start = i;
		for (; i < src.length; i++) {
			const c = src[i];
			if (c === '\\' && i + 1 < src.length && ASCII_PUNCT.test(src[i + 1])) {
				i++;
				continue;
			}
			// eslint-disable-next-line no-control-regex
			if (/[\s\x00-\x1f]/.test(c)) break;
			if (c === '(') depth++;
			else if (c === ')') {
				if (depth === 0) break;
				depth--;
			}
		}
		if (depth !== 0) return null;
		href = src.slice(start, i);
	}
	const beforeTitle = i;
	while (src[i] === ' ' || src[i] === '\t' || src[i] === '\n') i++;
	if (i > beforeTitle && (src[i] === '"' || src[i] === "'" || src[i] === '(')) {
		const closer = src[i] === '(' ? ')' : src[i];
		let j = i + 1;
		for (; j < src.length && src[j] !== closer; j++) if (src[j] === '\\') j++;
		if (j >= src.length) return null;
		i = j + 1;
		while (src[i] === ' ' || src[i] === '\t' || src[i] === '\n') i++;
	}
	if (src[i] !== ')') return null;
	return { href: href.replace(/\\([!-/:-@[-`{-~])/g, '$1'), end: i + 1 };
}

/** The `]` that closes the `[` at `at`, skipping code spans, autolinks and escapes; -1 when none. */
function closeBracket(src: string, at: number): number {
	let depth = 0;
	for (let i = at; i < src.length; i++) {
		const c = src[i];
		if (c === '\\') {
			i++;
			continue;
		}
		if (c === '`') {
			const run = /^`+/.exec(src.slice(i))![0];
			const end = src.indexOf(run, i + run.length);
			if (end > 0) {
				i = end + run.length - 1;
				continue;
			}
			i += run.length - 1;
			continue;
		}
		if (c === '<') {
			const m = AUTOLINK.exec(src.slice(i)) ?? HTML_TAG.exec(src.slice(i));
			if (m) {
				i += m[0].length - 1;
				continue;
			}
		}
		if (c === '[') depth++;
		else if (c === ']') {
			depth--;
			if (depth === 0) return i;
		}
	}
	return -1;
}

/** Read `src` into items: words, finished pieces and delimiter runs for emphasis. */
function scan(src: string, inLink: boolean): Item[] {
	const items: Item[] = [];
	let text = '';
	const flush = () => {
		if (text) items.push({ t: 'text', text });
		text = '';
	};
	const node = (n: Piece) => {
		flush();
		items.push({ t: 'node', node: n });
	};
	let i = 0;
	while (i < src.length) {
		const c = src[i];
		const rest = src.slice(i);
		if (c === '\\' && i + 1 < src.length && ASCII_PUNCT.test(src[i + 1])) {
			node({ kind: 'text', text: src[i + 1] });
			i += 2;
			continue;
		}
		if (c === '`') {
			const run = /^`+/.exec(rest)![0];
			let j = i + run.length;
			let found = -1;
			while (j < src.length) {
				const k = src.indexOf('`', j);
				if (k < 0) break;
				const r = /^`+/.exec(src.slice(k))![0];
				if (r.length === run.length) {
					found = k;
					break;
				}
				j = k + r.length;
			}
			if (found >= 0) {
				let code = src.slice(i + run.length, found).replace(/\n/g, ' ');
				if (/[^ ]/.test(code) && code.startsWith(' ') && code.endsWith(' '))
					code = code.slice(1, -1);
				node({ kind: 'text', text: code });
				i = found + run.length;
				continue;
			}
			text += run;
			i += run.length;
			continue;
		}
		if (c === '<') {
			const a = AUTOLINK.exec(rest);
			if (a && !inLink) {
				const body = a[1];
				const email = !/^[a-zA-Z][a-zA-Z0-9+.-]{1,31}:/.test(body);
				node({
					kind: 'link',
					href: email ? `mailto:${body}` : body,
					children: [{ kind: 'text', text: body }]
				});
				i += a[0].length;
				continue;
			}
			const h = HTML_TAG.exec(rest);
			if (h) {
				node({ kind: 'text', text: h[0] });
				i += h[0].length;
				continue;
			}
		}
		if (c === '!' && src[i + 1] === '[') {
			// A picture: block copy shows none, so only its words stay (as marked's tokens did).
			const close = closeBracket(src, i + 1);
			const tail = close > 0 ? linkTail(src, close + 1) : null;
			if (tail) {
				node({ kind: 'image', children: resolve(scan(src.slice(i + 2, close), true)) });
				i = tail.end;
				continue;
			}
		}
		if (c === '[') {
			const close = closeBracket(src, i);
			const tail = close > 0 ? linkTail(src, close + 1) : null;
			if (tail && !inLink) {
				const inner = src.slice(i + 1, close);
				node({ kind: 'link', href: tail.href, children: resolve(scan(inner, true)) });
				i = tail.end;
				continue;
			}
		}
		if (c === '*' || c === '_' || c === '~') {
			let end = i;
			while (src[end] === c) end++;
			const run = src.slice(i, end);
			const before = i === 0 ? '\n' : src[i - 1];
			const after = src[i + run.length] ?? '\n';
			const bs = SPACE.test(before);
			const as = SPACE.test(after);
			const bp = PUNCT.test(before);
			const ap = PUNCT.test(after);
			const left = !as && (!ap || bs || bp);
			const right = !bs && (!bp || as || ap);
			let open = left;
			let close = right;
			if (c === '_') {
				open = left && (!right || bp);
				close = right && (!left || ap);
			}
			if (c === '~' && run.length > 2) {
				text += run;
				i += run.length;
				continue;
			}
			flush();
			items.push({ t: 'delim', ch: c, len: run.length, open, close, orig: run.length });
			i += run.length;
			continue;
		}
		if (c === ' ' && /^ {2,}\n/.test(rest)) {
			// A hard break: marked keeps its spaces and line break as the words.
			const m = /^ {2,}\n/.exec(rest)![0];
			flush();
			items.push({ t: 'node', node: { kind: 'text', text: m } });
			i += m.length;
			while (src[i] === ' ') i++;
			continue;
		}
		if (!inLink) {
			const prev = i === 0 ? '' : src[i - 1];
			// http(s):// and ftp:// may start anywhere; www. only at the start, after a space or * _ ~ (.
			if (/[hHfF]/.test(c) || (/[wW]/.test(c) && (prev === '' || /[\s*_~(]/.test(prev)))) {
				const url = bareUrl(rest);
				if (url) {
					node({
						kind: 'link',
						href: /^www\./i.test(url) ? `http://${url}` : url,
						children: [{ kind: 'text', text: url }]
					});
					i += url.length;
					continue;
				}
			}
			// An email starts where marked's word reader stops: after a character an address cannot
			// hold, or after one it stops at (\ < ! [ ` * ~ _).
			if (
				/[A-Za-z0-9._+-]/.test(c) &&
				(prev === '' || !/[a-zA-Z0-9.!#$%&'*+/=?_`{|}~-]/.test(prev) || /[\\<![`*~_]/.test(prev))
			) {
				const m = EMAIL.exec(rest);
				if (m) {
					node({ kind: 'link', href: `mailto:${m[0]}`, children: [{ kind: 'text', text: m[0] }] });
					i += m[0].length;
					continue;
				}
			}
		}
		text += c;
		i++;
	}
	flush();
	return items;
}

/** CommonMark's emphasis pass over the delimiter runs, then the pieces in order. */
function resolve(items: Item[]): Piece[] {
	// Work on a list where each delimiter may wrap a span of earlier items.
	const list: (Item | { t: 'wrap'; node: Piece })[] = [...items];
	const bottom: Record<string, number> = {};
	for (let ci = 0; ci < list.length; ci++) {
		const closer = list[ci];
		if (closer.t !== 'delim' || !closer.close || closer.len === 0) continue;
		const key = `${closer.ch}${closer.open}${closer.orig % 3}`;
		let found = -1;
		for (let oi = ci - 1; oi >= (bottom[key] ?? -1) + 1; oi--) {
			const opener = list[oi];
			if (opener.t !== 'delim' || opener.ch !== closer.ch || !opener.open || opener.len === 0)
				continue;
			if (closer.ch === '~') {
				if (opener.len !== closer.len) continue;
			} else if (
				(opener.close || closer.open) &&
				(opener.orig + closer.orig) % 3 === 0 &&
				!(opener.orig % 3 === 0 && closer.orig % 3 === 0)
			)
				continue;
			found = oi;
			break;
		}
		if (found < 0) {
			bottom[key] = ci - 1;
			continue;
		}
		const opener = list[found] as Extract<Item, { t: 'delim' }>;
		const use = closer.ch === '~' ? closer.len : opener.len >= 2 && closer.len >= 2 ? 2 : 1;
		const inner = list.slice(found + 1, ci);
		const kind = closer.ch === '~' ? 'del' : use === 2 ? 'strong' : 'em';
		const wrapped: Piece = { kind, children: flatten(inner) };
		opener.len -= use;
		closer.len -= use;
		list.splice(found + 1, ci - found - 1, { t: 'wrap', node: wrapped });
		// The loop steps on to the closer again: what is left of it may close an earlier opener.
		ci = found + 1;
	}
	return flatten(list);
}

function flatten(list: (Item | { t: 'wrap'; node: Piece })[]): Piece[] {
	const out: Piece[] = [];
	for (const it of list) {
		if (it.t === 'text') out.push({ kind: 'text', text: it.text });
		else if (it.t === 'node' || it.t === 'wrap') out.push(it.node);
		else if (it.len > 0) out.push({ kind: 'text', text: it.ch.repeat(it.len) });
	}
	return out;
}

/** Pieces as InlineNodes, the way inline.ts always converted marked's tokens. */
function convert(pieces: Piece[]): InlineNode[] {
	const out: InlineNode[] = [];
	const push = (text: string) => {
		const last = out.at(-1);
		if (last?.kind === 'text') last.text += text;
		else if (text) out.push({ kind: 'text', text });
	};
	for (const p of pieces) {
		if (p.kind === 'text') push(p.text);
		else if (p.kind === 'strong' || p.kind === 'em')
			out.push({ kind: p.kind, children: convert(p.children) });
		else if (p.kind === 'link' && safeHref(p.href))
			out.push({
				kind: 'link',
				href: p.href,
				external: isExternal(p.href),
				children: convert(p.children)
			});
		else for (const k of convert(p.children)) k.kind === 'text' ? push(k.text) : out.push(k);
	}
	return out;
}

export function parseInline(src: string): InlineNode[] {
	return convert(resolve(scan(src, false)));
}

/** Every link address in inline copy, safe or not (for validation). */
export function inlineHrefs(src: string): string[] {
	const out: string[] = [];
	const walk = (ps: Piece[]) => {
		for (const p of ps) {
			if (p.kind === 'link') out.push(p.href);
			if (p.kind !== 'text') walk(p.children);
		}
	};
	walk(resolve(scan(src, false)));
	return out;
}
