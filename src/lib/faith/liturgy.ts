// The prayer reader's line classifier (DESIGN.md "Prayer reader"). The office texts were lifted
// from a printed prayer book, so they arrive as hard-wrapped lines with the book's conventions
// inside them: rubrics (instructions), "Officiant:" and "People:" lines, psalm titles with their
// Latin incipit, half-verses split by " * ", scripture citations and section titles. This module
// sorts those lines into blocks at render time only. It never rewords, summarises or drops a
// word: every character of the input that is not a line break or surrounding space comes back in
// exactly one block (`blockWords` proves it), and anything it cannot place is a plain paragraph.
// Pure, no bindings.
import type { Season } from '#lib/church-year.js';

export type LiturgyBlock =
	/** An instruction ("A hymn may be sung."), never said aloud. */
	| { kind: 'rubric'; text: string }
	/**
	 * A spoken line with its speaker ("People: ...", "V. ..."); `mark` is the speaker exactly as
	 * printed, `who` the name to show and `response` marks the people's part.
	 */
	| { kind: 'speaker'; who: string; mark: string; text: string; response: boolean }
	/** Several speakers named together ("Officiant and People"): the lines under it are theirs. */
	| { kind: 'label'; who: string; response: boolean }
	/** A psalm's title line: its number and the Latin incipit. */
	| { kind: 'psalm'; n: string; incipit: string }
	/** A section inside a psalm (Psalm 119's Hebrew letters). */
	| { kind: 'section'; text: string }
	/** A short heading inside the text ("The Apostles' Creed", "Advent"). */
	| { kind: 'title'; text: string }
	/** A scripture citation on its own line ("Luke 2:29-32"). */
	| { kind: 'cite'; text: string }
	/** A verse in two halves: before and after the book's asterisk. */
	| { kind: 'verse'; a: string; b: string }
	/** Running text: wrapped lines joined, deliberate short lines kept apart. */
	| { kind: 'para'; lines: string[] };

const WHO = '(Officiant|People|Celebrant|Reader|Priest|Leader|Minister|All)( and People)?';
const SPEAKER_LINE = new RegExp('^' + WHO + ':\\s*(.*)$');
const SPEAKER_ONLY = new RegExp('^' + WHO + '$');
const VERSICLE = /^([VR])\.\s+(.*)$/;
const PSALM_TITLE = /^Psalm (\d{1,3}(?::[\d,\-–]+)?)\s+([A-Z][A-Za-z,'’ ]*[A-Za-z])$/;
const HEBREW =
	/^(?:(?:Aleph|Beth|Gimel|Daleth|He|Waw|Zayin|Heth|Teth|Yodh|Kaph|Lamedh|Mem|Nun|Samekh|Ayin|Pe|Sadhe|Qoph|Resh|Shin|Taw)|Part [IVX]+)\s+[A-Z][a-z]+(?:,?\s[A-Za-z]+)*[.?!]?$/;
const VERSES = String.raw`\d+[a-z]?(?::\s?\d+[a-z]?)?(?:[-–]\d+[a-z]?(?::\d+[a-z]?)?)?`;
const MORE = String.raw`(?:[,;] ?` + VERSES + ')*';
const CITE = new RegExp(
	String.raw`^(?:[1-3] )?[A-Z][a-z]+(?: (?:of|the|[A-Z][a-z]+)){0,5},? ` + VERSES + MORE + '$'
);
const TRAILING_CITE = new RegExp(
	String.raw`^(.*[.!?"”’])\s+((?:[1-3] )?[A-Z][a-z]+(?: [A-Z][a-z]+)? \d+:\s?\d` +
		String.raw`[\d a-z:\-–]*?` +
		MORE +
		')$'
);
const RUBRIC =
	/\b(?:may be (?:sung|said|kept|used|added|offered|substituted|omitted)|(?:is|are) (?:sung or said|said or sung|sung|said|read)\b)|^(?:Except in |Here may |Here is |Silence may |Then follows|Then may be|All (?:stand|kneel|repeat)|or this$|or the following$)/;
const MARKER = /^(?:[A-H]|[IVX]{1,4})$/;
const SMALL = new Set(
	'a an and as at by for from in including into of on or other our the through to with its'.split(
		' '
	)
);
const TERMINAL = /[.;:!?]["”’)\]]*$/;
const STAR_END = /\s*\*\s*$/;
const STAR_MID = /\s\*\s/;

const isResponse = (who: string, and: string | undefined) =>
	who === 'People' || who === 'All' || !!and;
const startsLower = (s: string) => /^[a-z]/.test(s);

/** True when `next` carries on the line before it (a wrap, not a new line). */
export function continues(prev: string, next: string): boolean {
	// A short line that ends on a comma ("Our Father in heaven,") was set as a line on purpose,
	// even when the next one starts in lower case; a long one, or one cut mid-phrase, was wrapped.
	if (startsLower(next) && (prev.length >= 40 || !/[,;:.!?]$/.test(prev))) return true;
	return prev.length >= 52 && !TERMINAL.test(prev);
}

/** Joins hard-wrapped lines; lines that end where the book meant a break stay apart. */
export function joinWraps(lines: readonly string[]): string[] {
	const out: string[] = [];
	for (const l of lines) {
		if (out.length && continues(out[out.length - 1], l)) out[out.length - 1] += ' ' + l;
		else out.push(l);
	}
	return out;
}

/** A short heading line: capitalised words, no closing punctuation, not a wrap. */
export function isTitle(line: string, next: string | undefined): boolean {
	if (MARKER.test(line)) return true;
	if (line.length > 52 || !/^[A-Z]/.test(line) || /[.;:!?,*"”’')\]]$/.test(line)) return false;
	if (/\.\s/.test(line.replace(/\bSt\.\s/g, ''))) return false;
	if (next !== undefined && startsLower(next)) return false;
	const words = line.split(/\s+/).filter((w) => !/^\d/.test(w) && !SMALL.has(w.toLowerCase()));
	if (!words.length) return false;
	const caps = words.filter((w) => /^[A-Z]/.test(w)).length;
	return caps / words.length >= 0.6;
}

/** A part's heading from the office text: a speaker name, a citation, a psalm or a rubric. */
export function classifyHeading(heading: string): LiturgyBlock | null {
	const h = heading.trim();
	if (!h) return null;
	const who = h.match(SPEAKER_ONLY);
	if (who) return { kind: 'label', who: h, response: isResponse(who[1], who[2]) };
	const ps = h.match(PSALM_TITLE);
	if (ps) return { kind: 'psalm', n: ps[1], incipit: ps[2] };
	if (CITE.test(h)) return { kind: 'cite', text: h };
	return { kind: 'rubric', text: h };
}

/** Splits a closing "Amen." off a line so it can be set apart; the words are unchanged. */
export function splitAmen(line: string): [string, string] {
	const m = line.match(/^(.*?)\s*\b(Amen[.!]?)$/);
	return m ? [m[1], m[2]] : [line, ''];
}

/**
 * Splits a citation printed at the end of a line ("... given to us. Romans 5:5") so it can be
 * set quietly; the words are unchanged. Only after a sentence's end, never mid-sentence.
 */
export function splitCite(line: string): [string, string] {
	const m = line.match(TRAILING_CITE);
	return m ? [m[1], m[2]] : [line, ''];
}

/** The Gloria Patri, which closes the psalms and gets a quiet mark of its own. */
export const isDoxology = (text: string) => /^Glory (?:be )?to the Father\b/.test(text.trim());

type Open =
	| { kind: 'para'; lines: string[] }
	| { kind: 'rubric'; lines: string[] }
	| { kind: 'speaker'; who: string; mark: string; response: boolean; lines: string[] };

type Kind = 'speaker' | 'label' | 'psalm' | 'section' | 'cite' | 'rubric' | 'title' | 'text';

/**
 * Sorts a text into blocks. `psalm` is for the Psalter's own text: no title guessing there,
 * since a short verse line can look like a heading. `rubric` is a rubric printed just before the
 * text (an office part's heading): when the text's first line carries it on in lower case, the
 * two are one instruction.
 */
export function liturgyBlocks(
	text: string,
	opts: { psalm?: boolean; rubric?: string } = {}
): LiturgyBlock[] {
	const raw = text
		.replace(/\r\n?/g, '\n')
		.split('\n')
		.map((l) => l.trim());
	const out: LiturgyBlock[] = [];
	let open: Open | null = opts.rubric ? { kind: 'rubric', lines: [opts.rubric] } : null;
	let verse: { a: string; b: string[] } | null = null;

	const closeVerse = () => {
		if (verse) out.push({ kind: 'verse', a: verse.a, b: verse.b.join(' ') });
		verse = null;
	};
	const closeOpen = () => {
		if (!open) return;
		const joined = joinWraps(open.lines);
		if (open.kind === 'para' && joined.length) out.push({ kind: 'para', lines: joined });
		if (open.kind === 'rubric') out.push({ kind: 'rubric', text: joined.join(' ') });
		if (open.kind === 'speaker')
			out.push({
				kind: 'speaker',
				who: open.who,
				mark: open.mark,
				response: open.response,
				text: joined.join(' ')
			});
		open = null;
	};
	const flush = () => {
		closeVerse();
		closeOpen();
	};

	for (let i = 0; i < raw.length; i++) {
		const line = raw[i];
		const next = raw.slice(i + 1).find((l) => l !== '');
		if (!line) {
			flush();
			continue;
		}

		// The book's asterisk: the lines running into it are the first half.
		if (STAR_END.test(line) || STAR_MID.test(line)) {
			closeVerse();
			const lead: string[] = [];
			const o = open as Open | null;
			if (o?.kind === 'para') {
				while (o.lines.length) {
					const last = o.lines[o.lines.length - 1];
					if (TERMINAL.test(last) && !startsLower(lead[0] ?? line)) break;
					lead.unshift(o.lines.pop() as string);
				}
			}
			closeOpen();
			if (STAR_END.test(line)) {
				verse = { a: [...lead, line.replace(STAR_END, '')].join(' '), b: [] };
			} else {
				const at = line.search(STAR_MID);
				verse = {
					a: [...lead, line.slice(0, at)].join(' '),
					b: [line.slice(at).replace(/^\s\*\s/, '')]
				};
			}
			continue;
		}

		const vr = line.match(VERSICLE);
		const sp = line.match(SPEAKER_LINE);
		const only = line.match(SPEAKER_ONLY);
		const ps = line.match(PSALM_TITLE);
		const v = verse as { a: string; b: string[] } | null;
		const kind: Kind =
			sp || vr
				? 'speaker'
				: only
					? 'label'
					: ps
						? 'psalm'
						: HEBREW.test(line)
							? 'section'
							: CITE.test(line)
								? 'cite'
								: RUBRIC.test(line)
									? 'rubric'
									: !opts.psalm && !(v && !v.b.length) && isTitle(line, next)
										? 'title'
										: 'text';

		if (kind === 'text') {
			if (v) {
				// The second half: its first line, then anything that carries on in lower case.
				if (!v.b.length || startsLower(line)) {
					v.b.push(line);
					continue;
				}
				closeVerse();
			}
			const o = open as Open | null;
			const last = o?.lines[o.lines.length - 1];
			const carries =
				o?.kind === 'para' ||
				(o?.kind === 'speaker' && (last === undefined || continues(last, line))) ||
				(o?.kind === 'rubric' && startsLower(line));
			if (o && carries) {
				o.lines.push(line);
				continue;
			}
			closeOpen();
			open = { kind: 'para', lines: [line] };
			continue;
		}

		flush();
		if (vr) {
			open = {
				kind: 'speaker',
				who: vr[1] + '.',
				mark: vr[1] + '.',
				response: vr[1] === 'R',
				lines: [vr[2]]
			};
		} else if (sp) {
			const who = sp[1] + (sp[2] ?? '');
			open = {
				kind: 'speaker',
				who,
				mark: who + ':',
				response: isResponse(sp[1], sp[2]),
				lines: [sp[3]]
			};
		} else if (only && !only[2]) {
			// One speaker's name alone on its line: the line under it is theirs.
			open = {
				kind: 'speaker',
				who: line,
				mark: line,
				response: isResponse(only[1], only[2]),
				lines: []
			};
		} else if (only) {
			out.push({ kind: 'label', who: line, response: true });
		} else if (ps) {
			out.push({ kind: 'psalm', n: ps[1], incipit: ps[2] });
		} else if (kind === 'rubric') {
			open = { kind: 'rubric', lines: [line] };
		} else if (kind === 'section' || kind === 'cite' || kind === 'title') {
			out.push({ kind, text: line });
		}
	}
	flush();
	// A second half that wrapped onto a capitalised line ("... the LORD,\nO God of truth.") reads
	// as a one-line paragraph after the verse (a wrapped first half was already taken by the next
	// verse's asterisk): it belongs to the verse before.
	return out.flatMap((b, i) => {
		const prev = out[i - 1];
		if (b.kind === 'para' && b.lines.length === 1 && prev?.kind === 'verse') {
			prev.b = prev.b ? `${prev.b} ${b.lines[0]}` : b.lines[0];
			return [];
		}
		return [b];
	});
}

/**
 * One part of an office: its heading and its text as blocks. A rubric heading the text carries
 * on in lower case ("...these sentences of Scripture," then "or with the versicle...") becomes the
 * first block, joined with that line, instead of standing apart from it.
 */
export function officePart(heading: string, text: string): LiturgyBlock[] {
	const head = classifyHeading(heading);
	const first = text.trim().split('\n')[0]?.trim() ?? '';
	if (head?.kind === 'rubric' && startsLower(first))
		return liturgyBlocks(text, { rubric: head.text });
	return head ? [head, ...liturgyBlocks(text)] : liturgyBlocks(text);
}

/**
 * Clean prose (Spurgeon, the catechism, a creed, a collect): no guessing at rubrics or titles,
 * since a sentence like "it is said" must never turn into an instruction. Each line stays a line.
 */
export function plainBlocks(text: string): LiturgyBlock[] {
	const lines = text
		.replace(/\r\n?/g, '\n')
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);
	return lines.length ? [{ kind: 'para', lines }] : [];
}

/** A landmark for the contents rail: psalm titles and headings, with a stable anchor id. */
export interface Landmark {
	id: string;
	label: string;
}

const slug = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
		.slice(0, 40);

/** The anchor id of a block that is a landmark (`prefix` keeps ids unique on a page). */
export function anchorOf(b: LiturgyBlock, prefix: string): string | null {
	if (b.kind === 'psalm') return `${prefix}psalm-${slug(b.n)}`;
	if (b.kind === 'title' && b.text.length > 1) return `${prefix}${slug(b.text)}`;
	return null;
}

/** The landmarks of some blocks, in order: "Psalm 121", "The Apostles' Creed". */
export function landmarks(blocks: readonly LiturgyBlock[], prefix: string): Landmark[] {
	return blocks.flatMap((b) => {
		const id = anchorOf(b, prefix);
		if (!id) return [];
		return [{ id, label: b.kind === 'psalm' ? `Psalm ${b.n}` : b.kind === 'title' ? b.text : '' }];
	});
}

/**
 * The seasonal headings over Morning Prayer's opening sentences ("Advent", "Lent", "Easter
 * Season..."), and which season each belongs to. Headings for a day rather than a season (Trinity
 * Sunday, All Saints) count as other seasons; "Occasions of Thanksgiving" and "At any Time" are
 * for every day, so they are not seasonal at all.
 */
const SEASON_HEADINGS: readonly { re: RegExp; season: Season | null }[] = [
	{ re: /^Advent$/, season: 'advent' },
	{ re: /^Christmas$/, season: 'christmas' },
	{ re: /^Epiphany$/, season: 'epiphany' },
	{ re: /^Lent$/, season: 'lent' },
	{ re: /^Holy Week$/, season: 'holy-week' },
	{ re: /^Easter\b/, season: 'easter' },
	{ re: /^Trinity Sunday$/, season: null },
	{ re: /^All Saints\b/, season: null }
];

const headingOf = (label: string) => SEASON_HEADINGS.find((h) => h.re.test(label));

/** True for a heading over one season's opening sentences (not a part of the office itself). */
export const isSeasonHeading = (label: string) => !!headingOf(label);

/** A contents rail entry; `fold` holds the other seasons' headings under one row. */
export type RailItem = Landmark & { major?: boolean; fold?: Landmark[] };

/**
 * The rail with the opening sentences grouped: the current season's heading stays where it is,
 * every other season's heading folds under one "Other seasons" row at the place of the first one,
 * and everything else keeps its place. Only the rail changes: the text, its anchors and its order
 * are untouched and every heading is still in the rail. Fewer than two others: no fold.
 */
export function foldSeasons(
	items: readonly (Landmark & { major?: boolean })[],
	season: Season | null
): RailItem[] {
	const others = items.filter((it) => {
		const h = headingOf(it.label);
		return h && h.season !== season;
	});
	if (others.length < 2) return [...items];
	const fold: RailItem = { id: `fold-${others[0].id}`, label: 'Other seasons', fold: others };
	const out: RailItem[] = [];
	for (const it of items) {
		if (it === others[0]) out.push(fold);
		else if (!others.includes(it)) out.push(it);
	}
	return out;
}

/** Every word the blocks show, in order: the check that nothing was dropped or reworded. */
export function blockWords(blocks: readonly LiturgyBlock[]): string {
	return blocks
		.map((b) => {
			switch (b.kind) {
				case 'rubric':
				case 'section':
				case 'title':
				case 'cite':
					return b.text;
				case 'speaker':
					return `${b.mark} ${b.text}`;
				case 'label':
					return b.who;
				case 'psalm':
					return `Psalm ${b.n} ${b.incipit}`;
				case 'verse':
					return `${b.a} * ${b.b}`;
				case 'para':
					return b.lines.join(' ');
			}
		})
		.join(' ')
		.replace(/\s+/g, ' ')
		.trim();
}
