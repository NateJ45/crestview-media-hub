// Text edits for the guide editor's toolbar. Pure: every function takes the text and the
// selection as { value, start, end } and returns the new text and selection. The editor
// component applies the result to its <textarea>.

export interface TextState {
	value: string;
	start: number;
	end: number;
}

const bounds = (s: TextState): [number, number] => {
	const a = Math.max(0, Math.min(s.start, s.end, s.value.length));
	const b = Math.max(0, Math.min(Math.max(s.start, s.end), s.value.length));
	return [a, b];
};

// ---- Inline marks ----

/** Put `before` and `after` round the selection (or round a placeholder when nothing is selected). */
export function wrapSelection(
	s: TextState,
	before: string,
	after: string = before,
	placeholder = 'text'
): TextState {
	const [a, b] = bounds(s);
	const text = s.value.slice(a, b) || placeholder;
	const start = a + before.length;
	return {
		value: s.value.slice(0, a) + before + text + after + s.value.slice(b),
		start,
		end: start + text.length
	};
}

const WORD = /[\p{L}\p{N}]/u;

/** With a bare cursor in or against a word, select that word. */
function expandToWord(s: TextState): [number, number] {
	const [a, b] = bounds(s);
	if (a !== b) return [a, b];
	let from = a;
	let to = b;
	while (from > 0 && WORD.test(s.value[from - 1])) from--;
	while (to < s.value.length && WORD.test(s.value[to])) to++;
	return [from, to];
}

/**
 * Bold or italic. If the selection is already marked (the marks are inside the selection or
 * just outside it) the marks come off; otherwise they go on. A bare cursor in a word marks
 * that word.
 */
export function toggleWrap(s: TextState, mark: string, placeholder = 'text'): TextState {
	const [a, b] = expandToWord(s);
	const { value } = s;
	const sel = value.slice(a, b);
	const m = mark.length;

	if (sel.length >= 2 * m && sel.startsWith(mark) && sel.endsWith(mark)) {
		const inner = sel.slice(m, sel.length - m);
		return { value: value.slice(0, a) + inner + value.slice(b), start: a, end: a + inner.length };
	}
	if (a >= m && value.slice(a - m, a) === mark && value.slice(b, b + m) === mark) {
		return {
			value: value.slice(0, a - m) + sel + value.slice(b + m),
			start: a - m,
			end: a - m + sel.length
		};
	}
	return wrapSelection({ value, start: a, end: b }, mark, mark, placeholder);
}

/** Make a link. The selection (or `fallbackText`) is the words people see. */
export function linkAt(s: TextState, href: string, fallbackText = 'link text'): TextState {
	const [a, b] = bounds(s);
	const text = s.value.slice(a, b).replace(/\s+/g, ' ').trim() || fallbackText;
	const out = `[${text}](${href})`;
	return {
		value: s.value.slice(0, a) + out + s.value.slice(b),
		start: a + 1,
		end: a + 1 + text.length
	};
}

// ---- Blocks ----

/**
 * Insert a block of Markdown at the cursor (replacing any selection) with a blank line before
 * and after it. `select` is a piece of the snippet to leave selected, so the person can type
 * over the placeholder; without it the cursor goes after the block.
 */
export function insertBlock(s: TextState, snippet: string, select?: string): TextState {
	const [a, b] = bounds(s);
	const before = s.value.slice(0, a).replace(/[ 	]+$/, '');
	const after = s.value.slice(b).replace(/^[ 	]+/, '');
	const prefix = !before
		? ''
		: before.endsWith('\n\n')
			? ''
			: before.endsWith('\n')
				? '\n'
				: '\n\n';
	const suffix = after.startsWith('\n\n')
		? ''
		: after.startsWith('\n') || after === ''
			? '\n'
			: '\n\n';
	const at = a + prefix.length;
	const value = before + prefix + snippet + suffix + after;
	const i = select ? snippet.indexOf(select) : -1;
	if (select && i >= 0) return { value, start: at + i, end: at + i + select.length };
	const end = at + snippet.length;
	return { value, start: end, end };
}

export type CalloutTag = 'tip' | 'warning' | 'fix' | 'note';

const CALLOUT_WORDS: Record<CalloutTag, string> = {
	tip: 'Write your tip here.',
	warning: 'Write what to be careful about here.',
	fix: 'Write what to try here.',
	note: 'Write the note here.'
};

/** A callout box. Selected text becomes its body; with nothing selected a placeholder is inserted. */
export function calloutBlock(s: TextState, tag: CalloutTag): TextState {
	const [a, b] = bounds(s);
	const sel = s.value.slice(a, b).trim();
	if (sel) {
		const lines = sel.split('\n').map((l) => (l.trim() ? `> ${l}` : '>'));
		return insertBlock({ ...s, start: a, end: b }, [`> [!${tag}]`, ...lines].join('\n'));
	}
	const text = CALLOUT_WORDS[tag];
	return insertBlock(s, `> [!${tag}]\n> ${text}`, text);
}

/** An expandable section. Selected text becomes what is inside it. */
export function detailsBlock(s: TextState): TextState {
	const [a, b] = bounds(s);
	const sel = s.value.slice(a, b).trim();
	const title = 'Title people click to open';
	const body = sel || 'Write what is inside here.';
	return insertBlock(
		{ ...s, start: a, end: b },
		`<details>\n<summary>${title}</summary>\n\n${body}\n\n</details>`,
		title
	);
}

export const TABLE_SNIPPET =
	'| Heading | Heading |\n| --- | --- |\n| Text | Text |\n| Text | Text |';

export const imageMarkdown = (alt: string, url: string): string =>
	`![${alt
		.replace(/[[\]\n\r]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()}](${url})`;

const YOUTUBE =
	/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#][^\s]*)?$/i;

/** The address if it is a YouTube link the reader can show, else null. */
export function youtubeLink(raw: string): string | null {
	const t = raw.trim();
	return YOUTUBE.test(t) ? t : null;
}

// ---- Line prefixes (headings and lists) ----

export type LineKind = 'h2' | 'h3' | 'ul' | 'ol';

const LINE_KINDS: Record<LineKind, { make: (i: number) => string; has: RegExp }> = {
	h2: { make: () => '## ', has: /^## (?!#)/ },
	h3: { make: () => '### ', has: /^### (?!#)/ },
	ul: { make: () => '- ', has: /^[-*+] / },
	ol: { make: (i) => `${i + 1}. `, has: /^\d+[.)] / }
};
const ANY_PREFIX = /^(#{1,6} |[-*+] |\d+[.)] )/;

/**
 * Turn the lines the selection touches into a heading, bullets or numbered steps. Doing it
 * again on lines that already have the prefix takes it off. Blank lines in a longer
 * selection are left alone.
 */
export function toggleLines(s: TextState, kind: LineKind): TextState {
	const [a, b] = bounds(s);
	const { value } = s;
	const from = value.lastIndexOf('\n', a - 1) + 1;
	const last = b > a && value[b - 1] === '\n' ? b - 1 : b;
	const nl = value.indexOf('\n', last);
	const to = nl === -1 ? value.length : nl;
	const lines = value.slice(from, to).split('\n');
	const k = LINE_KINDS[kind];
	const single = lines.length === 1;
	const indent = (l: string) => /^[ \t]*/.exec(l)![0];
	const targets = lines.map((l, i) => (single || l.trim() ? i : -1)).filter((i) => i >= 0);
	const allHave =
		targets.length > 0 && targets.every((i) => k.has.test(lines[i].slice(indent(lines[i]).length)));

	let n = 0;
	const out = lines.map((l, i) => {
		if (!targets.includes(i)) return l;
		const ind = indent(l);
		const rest = l.slice(ind.length).replace(ANY_PREFIX, '');
		return allHave ? ind + rest : ind + k.make(n++) + rest;
	});
	const text = out.join('\n');
	const next = value.slice(0, from) + text + value.slice(to);
	return a === b
		? { value: next, start: from + text.length, end: from + text.length }
		: { value: next, start: from, end: from + text.length };
}

const LINE_STARTERS: Record<LineKind, { snippet: string; select: string }> = {
	h2: { snippet: '## Heading', select: 'Heading' },
	h3: { snippet: '### Smaller heading', select: 'Smaller heading' },
	ul: { snippet: '- First point\n- Second point', select: 'First point' },
	ol: { snippet: '1. First step\n2. Second step', select: 'First step' }
};

/** Is the cursor on an empty line (nothing selected)? */
export function onBlankLine(s: TextState): boolean {
	const [a, b] = bounds(s);
	if (a !== b) return false;
	const from = s.value.lastIndexOf('\n', a - 1) + 1;
	const nl = s.value.indexOf('\n', a);
	return !s.value.slice(from, nl === -1 ? s.value.length : nl).trim();
}

/**
 * The heading and list buttons: on an empty line they put in a starter to type over (so there
 * is something to see); on text they turn the line or lines into that kind, or back.
 */
export function lineButton(s: TextState, kind: LineKind): TextState {
	if (!onBlankLine(s)) return toggleLines(s, kind);
	const { snippet, select } = LINE_STARTERS[kind];
	return insertBlock(s, snippet, select);
}

// ---- Applying a result to a textarea ----

/**
 * The smallest replacement that turns `oldValue` into `newValue`: delete [from, to) and put
 * `insert` there. The editor selects that range and types the text with
 * execCommand('insertText'), which keeps the browser's own undo working.
 */
export function diffRange(
	oldValue: string,
	newValue: string
): { from: number; to: number; insert: string } {
	let from = 0;
	const max = Math.min(oldValue.length, newValue.length);
	while (from < max && oldValue[from] === newValue[from]) from++;
	let tailOld = oldValue.length;
	let tailNew = newValue.length;
	while (tailOld > from && tailNew > from && oldValue[tailOld - 1] === newValue[tailNew - 1]) {
		tailOld--;
		tailNew--;
	}
	return { from, to: tailOld, insert: newValue.slice(from, tailNew) };
}
