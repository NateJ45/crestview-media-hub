// Wiki Markdown -> a small typed AST. Pure: no server imports, safe in the browser.
//
// Only the `marked` lexer is used (tokens), never its HTML output, and the AST is rendered by
// Svelte components, never with {@html}. So the safety rules live here:
//   - raw HTML (script, img onerror, iframes...) becomes plain text, except the one
//     <details><summary> pattern, which is turned into a `details` block;
//   - links keep only https:, http:, mailto:, tel:, site-relative "/..." and "#..." URLs;
//   - images keep only /wiki/asset/<id> and https: URLs;
//   - anything else is dropped to its visible text.
import { Lexer, type Token, type Tokens } from 'marked';
import type { Block, CalloutVariant, Inline, ParsedDoc, DocHeading, DocSection } from './types.js';

// ---- URL allowlist ----

function schemeOf(url: string): string | null {
	const m = /^([a-z][a-z0-9+.-]*):/i.exec(url);
	return m ? m[1].toLowerCase() : null;
}

/** Strip whitespace and control characters browsers ignore inside a scheme ("java\tscript:"). */
function clean(raw: string): string {
	return raw.replace(
		new RegExp('[\\u0000-\\u0020\\u007f-\\u009f\\u200b-\\u200f\\u2028\\u2029\\ufeff]', 'g'),
		''
	);
}

/** The URL if a link may keep it, else null. */
export function safeLinkUrl(raw: string): string | null {
	const url = clean(raw);
	if (!url) return null;
	const scheme = schemeOf(url);
	if (scheme) return ['https', 'http', 'mailto', 'tel'].includes(scheme) ? url : null;
	if (url.startsWith('#')) return url;
	// Site-relative only: "//host" and "/\host" are other sites.
	if (url.startsWith('/') && url[1] !== '/' && url[1] !== '\\') return url;
	return null;
}

/** The URL if an image may keep it, else null. */
export function safeImageUrl(raw: string): string | null {
	const url = clean(raw);
	if (/^\/wiki\/asset\/[A-Za-z0-9_-]+$/.test(url)) return url;
	if (schemeOf(url) === 'https' && url.length > 8) return url;
	return null;
}

// ---- Helpers ----

const decode = (s: string): string =>
	s
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/&amp;/g, '&');

const YOUTUBE =
	/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#][^\s]*)?$/i;

export function slugify(text: string): string {
	const s = text
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return s || 'section';
}

interface Ctx {
	used: Set<string>;
	headings: DocHeading[];
}

function uniqueId(ctx: Ctx, text: string): string {
	const base = slugify(text);
	let id = base;
	for (let n = 2; ctx.used.has(id); n++) id = `${base}-${n}`;
	ctx.used.add(id);
	return id;
}

// ---- Inline ----

function inlineText(tokens: Inline[]): string {
	return tokens
		.map((i) => {
			switch (i.t) {
				case 'text':
				case 'code':
					return i.text;
				case 'br':
					return ' ';
				default:
					return inlineText(i.children);
			}
		})
		.join('');
}

function inlineOne(tok: Token): Inline[] {
	switch (tok.type) {
		case 'text': {
			const t = tok as Tokens.Text;
			if (t.tokens?.length) return inlines(t.tokens);
			return [{ t: 'text', text: decode(t.text) }];
		}
		case 'escape':
			return [{ t: 'text', text: (tok as Tokens.Escape).text }];
		case 'strong':
			return [{ t: 'strong', children: inlines((tok as Tokens.Strong).tokens) }];
		case 'em':
			return [{ t: 'em', children: inlines((tok as Tokens.Em).tokens) }];
		case 'del':
			return inlines((tok as Tokens.Del).tokens);
		case 'codespan':
			return [{ t: 'code', text: decode((tok as Tokens.Codespan).text) }];
		case 'br':
			return [{ t: 'br' }];
		case 'link': {
			const l = tok as Tokens.Link;
			const href = safeLinkUrl(l.href);
			const children = inlines(l.tokens);
			return href ? [{ t: 'link', href, children }] : children;
		}
		case 'image': {
			// An image inside a link or a run of text cannot be a block: keep its alt text.
			const alt = decode((tok as Tokens.Image).text);
			return alt ? [{ t: 'text', text: alt }] : [];
		}
		case 'html': {
			const raw = (tok as Tokens.HTML).raw;
			if (/^<br\s*\/?>$/i.test(raw.trim())) return [{ t: 'br' }];
			return [{ t: 'text', text: raw }];
		}
		default: {
			const t = tok as { raw?: string; text?: string };
			const text = t.text ?? t.raw ?? '';
			return text ? [{ t: 'text', text: decode(text) }] : [];
		}
	}
}

function inlines(tokens: Token[] | undefined): Inline[] {
	const out: Inline[] = [];
	for (const tok of tokens ?? []) out.push(...inlineOne(tok));
	return out;
}

/** A paragraph's inline tokens as blocks: allowed images are lifted out as image blocks. */
function paragraphBlocks(tokens: Token[] | undefined): Block[] {
	const out: Block[] = [];
	let buf: Inline[] = [];
	const flush = () => {
		while (buf.length && buf[buf.length - 1].t === 'br') buf.pop();
		while (buf.length && buf[0].t === 'br') buf.shift();
		const blank = buf.every((i) => i.t === 'text' && !i.text.trim());
		if (buf.length && !blank) out.push({ t: 'p', children: buf });
		buf = [];
	};
	for (const tok of tokens ?? []) {
		if (tok.type === 'image') {
			const img = tok as Tokens.Image;
			const src = safeImageUrl(img.href);
			if (src) {
				flush();
				out.push({ t: 'image', src, alt: decode(img.text) });
				continue;
			}
		}
		buf.push(...inlineOne(tok));
	}
	flush();
	return out;
}

// ---- Blocks ----

const CALLOUT = /^\[!(tip|warning|fix|note)\][ \t]*([^\n]*)\n?([\s\S]*)$/i;

interface Frame {
	summary: string;
	blocks: Block[];
}

function convert(tokens: Token[], ctx: Ctx, inList = false): Block[] {
	const root: Frame = { summary: '', blocks: [] };
	const stack: Frame[] = [root];
	const top = () => stack[stack.length - 1];
	const closeTop = () => {
		const f = stack.pop() as Frame;
		top().blocks.push({ t: 'details', summary: f.summary, blocks: f.blocks });
	};

	const html = (raw: string) => {
		const re = /<\/?details\b[^>]*>|<summary\b[^>]*>([\s\S]*?)<\/summary>/gi;
		const found = [...raw.matchAll(re)];
		if (!found.length) {
			// Any other raw HTML is shown as text, never run.
			const text = raw.trim();
			if (text) top().blocks.push({ t: 'p', children: [{ t: 'text', text }] });
			return;
		}
		let at = 0;
		const residue = (end: number) => {
			const piece = raw.slice(at, end).trim();
			if (piece) top().blocks.push(...convert(Lexer.lex(piece, { gfm: true }), ctx, inList));
		};
		for (const m of found) {
			residue(m.index);
			at = m.index + m[0].length;
			const tag = m[0].toLowerCase();
			if (tag.startsWith('</details')) {
				if (stack.length > 1) closeTop();
			} else if (tag.startsWith('<details')) {
				stack.push({ summary: '', blocks: [] });
			} else if (stack.length > 1) {
				top().summary = decode(m[1].replace(/<[^>]*>/g, ''))
					.replace(/\s+/g, ' ')
					.trim();
			}
		}
		residue(raw.length);
	};

	for (const tok of tokens) {
		switch (tok.type) {
			case 'space':
			case 'def':
				break;
			case 'html':
				html((tok as Tokens.HTML).raw);
				break;
			case 'heading': {
				const h = tok as Tokens.Heading;
				const children = inlines(h.tokens);
				const text = inlineText(children).trim();
				const level = Math.min(Math.max(h.depth, 2), 4) as 2 | 3 | 4;
				const id = uniqueId(ctx, text);
				ctx.headings.push({ id, text, level });
				top().blocks.push({ t: 'heading', level, id, children });
				break;
			}
			case 'paragraph': {
				const p = tok as Tokens.Paragraph;
				const m = YOUTUBE.exec(p.text.trim());
				if (m) top().blocks.push({ t: 'video', id: m[1] });
				else top().blocks.push(...paragraphBlocks(p.tokens));
				break;
			}
			case 'text': {
				const t = tok as Tokens.Text;
				top().blocks.push(
					...paragraphBlocks(t.tokens ?? [{ type: 'text', raw: t.text, text: t.text }])
				);
				break;
			}
			case 'list': {
				const l = tok as Tokens.List;
				const items = l.items.map((it) => convert(it.tokens, ctx, true));
				if (l.ordered && !inList) top().blocks.push({ t: 'steps', items });
				else
					top().blocks.push({
						t: 'list',
						ordered: l.ordered,
						start: typeof l.start === 'number' ? l.start : 1,
						items
					});
				break;
			}
			case 'blockquote': {
				const q = tok as Tokens.Blockquote;
				const m = CALLOUT.exec(q.text.trim());
				if (m) {
					const variant = m[1].toLowerCase() as CalloutVariant;
					const first = m[2].trim();
					const rest = m[3].trim();
					// "> [!tip] Short title" with a body under it: title. With nothing under it: the text is the body.
					const title = first && rest ? first : null;
					const bodySrc = first && !rest ? first : rest;
					const blocks = bodySrc ? convert(Lexer.lex(bodySrc, { gfm: true }), ctx, inList) : [];
					top().blocks.push({ t: 'callout', variant, title, blocks });
				} else {
					top().blocks.push({ t: 'quote', blocks: convert(q.tokens, ctx, true) });
				}
				break;
			}
			case 'code': {
				const c = tok as Tokens.Code;
				top().blocks.push({ t: 'code', lang: (c.lang ?? '').split(/\s+/)[0], text: c.text });
				break;
			}
			case 'hr':
				top().blocks.push({ t: 'hr' });
				break;
			case 'table': {
				const tb = tok as Tokens.Table;
				top().blocks.push({
					t: 'table',
					header: tb.header.map((c) => inlines(c.tokens)),
					rows: tb.rows.map((r) => r.map((c) => inlines(c.tokens))),
					align: tb.align
				});
				break;
			}
			default: {
				const t = tok as { raw?: string };
				const text = (t.raw ?? '').trim();
				if (text) top().blocks.push({ t: 'p', children: [{ t: 'text', text }] });
			}
		}
	}
	while (stack.length > 1) closeTop();
	return root.blocks;
}

/**
 * Blocks for a run of top-level tokens from one `Lexer.lex` of a whole page. The formatted
 * editor uses it to map each stretch of the source to the blocks it shows, so an untouched
 * stretch can be saved back exactly as it was written.
 */
export function blocksFromTokens(tokens: Token[]): Block[] {
	return convert(tokens, { used: new Set(), headings: [] });
}

/** Parse wiki Markdown into blocks plus the list of headings (for the contents list). */
export function parseWiki(md: string): ParsedDoc {
	const ctx: Ctx = { used: new Set(), headings: [] };
	const tokens = Lexer.lex(md.replace(/\r\n?/g, '\n'), { gfm: true });
	const blocks = convert(tokens, ctx);
	return { blocks, headings: ctx.headings };
}

// ---- Text for search ----

/** One block's readable text (search, and the privacy page's plain reader). */
export function blockText(b: Block): string {
	switch (b.t) {
		case 'heading':
		case 'p':
			return inlineText(b.children);
		case 'list':
		case 'steps':
			return b.items.map((it) => it.map(blockText).join(' ')).join(' ');
		case 'callout':
			return [b.title ?? '', ...b.blocks.map(blockText)].join(' ');
		case 'details':
			return [b.summary, ...b.blocks.map(blockText)].join(' ');
		case 'quote':
			return b.blocks.map(blockText).join(' ');
		case 'image':
			return b.alt;
		case 'table':
			return [...b.header, ...b.rows.flat()].map(inlineText).join(' ');
		case 'code':
			return b.text;
		default:
			return '';
	}
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** All the readable text of a document, one line. */
export function plainText(doc: ParsedDoc): string {
	return squash(doc.blocks.map(blockText).join(' '));
}

/** The document cut at h2 and h3 headings: the intro first (no heading), then each section. */
export function sections(doc: ParsedDoc): DocSection[] {
	const out: DocSection[] = [{ text: '' }];
	for (const b of doc.blocks) {
		if (b.t === 'heading' && b.level <= 3) {
			out.push({ heading: inlineText(b.children).trim(), anchor: b.id, text: '' });
		} else {
			const cur = out[out.length - 1];
			cur.text += ' ' + blockText(b);
		}
	}
	for (const s of out) s.text = squash(s.text);
	return out.filter((s, i) => i === 0 || s.heading || s.text);
}
