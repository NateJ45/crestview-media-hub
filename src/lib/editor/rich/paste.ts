// Paste clean-up as plain string work (no DOM), so it can be tested in Node.
//
// Word and Google Docs do not always paste lists as <ul>/<ol>:
// - Word marks each list line as a paragraph with `mso-list:l0 level1` in its style and the
//   bullet or number as text inside a `mso-list:Ignore` span.
// - Some copies (Google Docs "paste without formatting", Pages, email) arrive as paragraphs or
//   lines that begin with a typed bullet or "1.".
// listsFromParagraphs turns those runs of paragraphs into real lists before ProseMirror parses
// the HTML; textToListHtml does the same for plain text. Nothing else is changed.

const BULLET = /^(?:[•◦▪▫·‣⁃○●■□]\s*|[-*–]\s+)/;
const NUMBER = /^\(?(\d{1,3}|[a-zA-Z]|[ivxlcIVXLC]{1,5})[.)]\s+/;

const decode = (s: string) =>
	s
		.replace(/&nbsp;|&#160;/gi, ' ')
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;/gi, "'")
		// Last, so "&amp;lt;" stays the text "&lt;" and is not decoded twice.
		.replace(/&amp;/gi, '&');

const textOf = (html: string) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ');

interface Line {
	kind: 'ul' | 'ol';
	level: number;
	body: string;
	start?: number;
}

/** Strip a typed marker ("• ", "1. ") from the front of a paragraph's inner HTML. */
function stripMarker(inner: string, marker: RegExp): string {
	// The marker may sit after opening tags (<span>…): remove it from the first text run only.
	return inner.replace(/^((?:\s|<[^>]*>)*)([^<]*)/, (_, tags: string, text: string) => {
		return tags + esc(decode(text).replace(/^\s+/, '').replace(marker, ''));
	});
}

function wordLine(attrs: string, inner: string): Line | null {
	const m = /mso-list:\s*l\d+\s+level(\d+)/i.exec(attrs);
	if (!m) return null;
	const level = Math.max(1, Number(m[1]) || 1);
	const ignore = /<span[^>]*mso-list:\s*Ignore[^>]*>([\s\S]*?)<\/span>(?:\s*<\/span>)*/i.exec(
		inner
	);
	const marker = ignore ? textOf(ignore[1]).trim() : '';
	const body = ignore ? inner.replace(ignore[0], '') : inner;
	const num = /^\(?(\d{1,3})[.)]?$/.exec(marker);
	const ordered = !!num || /^\(?([a-zA-Z]|[ivxlcIVXLC]{1,5})[.)]$/.test(marker);
	return {
		kind: ordered ? 'ol' : 'ul',
		level,
		body: body.replace(/^(\s|&nbsp;)+/i, ''),
		start: num ? Number(num[1]) : undefined
	};
}

function typedLine(inner: string): Line | null {
	const t = textOf(inner).trim();
	if (BULLET.test(t) && t.replace(BULLET, '').trim()) {
		return { kind: 'ul', level: 1, body: stripMarker(inner, BULLET) };
	}
	const n = NUMBER.exec(t);
	if (n && t.replace(NUMBER, '').trim()) {
		const start = /^\d+$/.test(n[1]) ? Number(n[1]) : undefined;
		return { kind: 'ol', level: 1, body: stripMarker(inner, NUMBER), start };
	}
	return null;
}

/** Nested <ul>/<ol> for a run of lines (levels deeper than one step are clamped). */
function render(lines: Line[]): string {
	let out = '';
	const open: Line['kind'][] = [];
	let level = 0;
	for (const l of lines) {
		const want = Math.min(l.level, level + 1);
		while (level > want) {
			out += `</li></${open.pop()}>`;
			level--;
		}
		if (level === want && open[open.length - 1] !== l.kind) {
			out += `</li></${open.pop()}>`;
			level--;
		}
		if (level < want) {
			const start = l.kind === 'ol' && l.start && l.start !== 1 ? ` start="${l.start}"` : '';
			out += `<${l.kind}${start}>`;
			open.push(l.kind);
			level++;
		} else {
			out += '</li>';
		}
		out += `<li><p>${l.body}</p>`;
	}
	while (open.length) out += `</li></${open.pop()}>`;
	return out;
}

/**
 * Runs of list-like paragraphs become lists. Word's mso-list paragraphs always count; typed
 * bullets count from one line, typed numbers only from two in a row (so a single paragraph
 * that starts "1. " stays a paragraph).
 */
export function listsFromParagraphs(html: string): string {
	const para = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
	let out = '';
	let last = 0;
	let run: { lines: Line[]; from: number; to: number; word: boolean } | null = null;

	const flush = () => {
		if (!run) return;
		const ok = run.word || run.lines.some((l) => l.kind === 'ul') || run.lines.length > 1;
		out += ok ? render(run.lines) : html.slice(run.from, run.to);
		last = run.to;
		run = null;
	};

	for (let m = para.exec(html); m; m = para.exec(html)) {
		const word = wordLine(m[1], m[2]);
		const line = word ?? typedLine(m[2]);
		const between = html.slice(run ? run.to : last, m.index);
		if (run && (!line || between.replace(/<\/?(span|b|div|font)[^>]*>/gi, '').trim())) flush();
		if (!line) continue;
		if (!run) {
			out += html.slice(last, m.index);
			run = { lines: [], from: m.index, to: m.index, word: false };
		}
		run.lines.push(line);
		run.word ||= !!word;
		run.to = m.index + m[0].length;
	}
	flush();
	return out + html.slice(last);
}

const esc = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Plain text with list-like lines, as HTML with real lists; null when it has none, so the
 * editor's usual plain-text paste runs.
 */
export function textToListHtml(text: string): string | null {
	const html = text
		.replace(/\r\n?/g, '\n')
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean)
		.map((t) => `<p>${esc(t)}</p>`)
		.join('\n');
	const listed = listsFromParagraphs(html);
	return /<(ul|ol)\b/.test(listed) ? listed : null;
}
