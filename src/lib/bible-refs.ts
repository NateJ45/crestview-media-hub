// Finds scripture references in free text ("John 3:16", "1 Cor 13:4-7", "Ps 23"). Pure and
// import-free. Only real book names and common abbreviations match, and a bare chapter ("Mark 5")
// only counts when no word follows it, so "Mark 5 minutes" is left alone. At most 5 per text.
// `refLabel` is the reference as API.Bible's cache keys it (`verse_cache.ref`, the format
// `passageIdOf` in bible-ref.ts reads); `refKey` is the API.Bible passage id.

export interface BibleRef {
	/** Canonical book name, as `passageIdOf` knows it ("Psalm", "1 Corinthians"). */
	book: string;
	chapter: number;
	verseFrom?: number;
	verseTo?: number;
	/** The words as typed. */
	text: string;
	start: number;
	end: number;
}

export const MAX_REFS = 5;

// [canonical name, API.Bible book code, other spellings]
const BOOKS: [string, string, string[]][] = [
	['Genesis', 'GEN', ['gen', 'ge', 'gn']],
	['Exodus', 'EXO', ['exod', 'exo']],
	['Leviticus', 'LEV', ['lev']],
	['Numbers', 'NUM', ['num']],
	['Deuteronomy', 'DEU', ['deut', 'dt']],
	['Joshua', 'JOS', ['josh']],
	['Judges', 'JDG', ['judg']],
	['Ruth', 'RUT', []],
	['1 Samuel', '1SA', ['1 sam']],
	['2 Samuel', '2SA', ['2 sam']],
	['1 Kings', '1KI', ['1 kgs', '1 ki']],
	['2 Kings', '2KI', ['2 kgs', '2 ki']],
	['1 Chronicles', '1CH', ['1 chron', '1 chr']],
	['2 Chronicles', '2CH', ['2 chron', '2 chr']],
	['Ezra', 'EZR', []],
	['Nehemiah', 'NEH', ['neh']],
	['Esther', 'EST', ['esth']],
	['Job', 'JOB', []],
	['Psalm', 'PSA', ['psalms', 'ps', 'psa', 'pslm']],
	['Proverbs', 'PRO', ['prov', 'pro']],
	['Ecclesiastes', 'ECC', ['eccl', 'eccles']],
	['Song of Songs', 'SNG', ['song of solomon', 'song of sol', 'sos']],
	['Isaiah', 'ISA', ['isa']],
	['Jeremiah', 'JER', ['jer']],
	['Lamentations', 'LAM', ['lam']],
	['Ezekiel', 'EZK', ['ezek', 'eze']],
	['Daniel', 'DAN', ['dan']],
	['Hosea', 'HOS', ['hos']],
	['Joel', 'JOL', []],
	['Amos', 'AMO', []],
	['Obadiah', 'OBA', ['obad']],
	['Jonah', 'JON', []],
	['Micah', 'MIC', ['mic']],
	['Nahum', 'NAM', ['nah']],
	['Habakkuk', 'HAB', ['hab']],
	['Zephaniah', 'ZEP', ['zeph']],
	['Haggai', 'HAG', ['hag']],
	['Zechariah', 'ZEC', ['zech']],
	['Malachi', 'MAL', ['mal']],
	['Matthew', 'MAT', ['matt', 'mt']],
	['Mark', 'MRK', ['mk']],
	['Luke', 'LUK', ['lk']],
	['John', 'JHN', ['jn']],
	['Acts', 'ACT', []],
	['Romans', 'ROM', ['rom']],
	['1 Corinthians', '1CO', ['1 cor']],
	['2 Corinthians', '2CO', ['2 cor']],
	['Galatians', 'GAL', ['gal']],
	['Ephesians', 'EPH', ['eph']],
	['Philippians', 'PHP', ['phil', 'php']],
	['Colossians', 'COL', ['col']],
	['1 Thessalonians', '1TH', ['1 thess', '1 thes']],
	['2 Thessalonians', '2TH', ['2 thess', '2 thes']],
	['1 Timothy', '1TI', ['1 tim']],
	['2 Timothy', '2TI', ['2 tim']],
	['Titus', 'TIT', []],
	['Philemon', 'PHM', ['philem']],
	['Hebrews', 'HEB', ['heb']],
	['James', 'JAS', ['jas']],
	['1 Peter', '1PE', ['1 pet']],
	['2 Peter', '2PE', ['2 pet']],
	['1 John', '1JN', ['1 jn']],
	['2 John', '2JN', ['2 jn']],
	['3 John', '3JN', ['3 jn']],
	['Jude', 'JUD', []],
	['Revelation', 'REV', ['rev', 'revelations']]
];

const norm = (s: string) =>
	s
		.toLowerCase()
		.replace(/\./g, '')
		.replace(/^(\d)\s*/, '$1 ')
		.replace(/\s+/g, ' ')
		.trim();

const ALIAS = new Map<string, number>();
BOOKS.forEach(([name, , others], i) => {
	ALIAS.set(norm(name), i);
	for (const o of others) ALIAS.set(norm(o), i);
});

const pattern = [...ALIAS.keys()]
	.sort((a, b) => b.length - a.length)
	.map((k) => k.replace(/^(\d) /, '$1\\s?').replace(/ /g, '\\s+'))
	.join('|');

const DASH = '[-\\u2013\\u2014]';
const RE = new RegExp(
	`(?<![A-Za-z0-9])(${pattern})\\.?\\s*(\\d{1,3})` +
		`(?:\\s*:\\s*(\\d{1,3})(?:\\s*${DASH}\\s*(\\d{1,3}))?` +
		`|[,;]?\\s*vv?\\.?\\s*(\\d{1,3})(?:\\s*${DASH}\\s*(\\d{1,3}))?)?(?![0-9])`,
	'gi'
);

/** Scripture references in `text`, in order, at most 5. */
export function bibleRefs(text: string): BibleRef[] {
	const out: BibleRef[] = [];
	if (typeof text !== 'string' || !text) return out;
	RE.lastIndex = 0;
	let m: RegExpExecArray | null;
	while ((m = RE.exec(text)) && out.length < MAX_REFS) {
		const idx = ALIAS.get(norm(m[1]));
		if (idx === undefined) continue;
		const chapter = Number(m[2]);
		const from = m[3] ?? m[5];
		const to = m[4] ?? m[6];
		if (chapter < 1 || chapter > 150) continue;
		const end = m.index + m[0].length;
		if (from === undefined) {
			// A bare chapter must stand alone: "Mark 5 minutes" and "John 3: hello" are not references.
			if (/^\s*[:A-Za-z0-9]/.test(text.slice(end))) continue;
		}
		const verseFrom = from === undefined ? undefined : Number(from);
		if (verseFrom !== undefined && (verseFrom < 1 || verseFrom > 176)) continue;
		let verseTo = to === undefined ? undefined : Number(to);
		if (verseFrom === undefined || verseTo === undefined || verseTo <= verseFrom || verseTo > 176)
			verseTo = undefined;
		const ref: BibleRef = {
			book: BOOKS[idx][0],
			chapter,
			text: m[0].trim(),
			start: m.index,
			end
		};
		if (verseFrom !== undefined) ref.verseFrom = verseFrom;
		if (verseTo !== undefined) ref.verseTo = verseTo;
		out.push(ref);
	}
	return out;
}

/** "Colossians 3:23-24", "Psalm 23": the reference as `verse_cache` keys it. */
export function refLabel(ref: BibleRef): string {
	if (ref.verseFrom === undefined) return `${ref.book} ${ref.chapter}`;
	const tail = ref.verseTo !== undefined ? `-${ref.verseTo}` : '';
	return `${ref.book} ${ref.chapter}:${ref.verseFrom}${tail}`;
}

/** API.Bible's passage id: "COL.3.23-COL.3.24", "JHN.3.16", or "PSA.23" for a whole chapter. */
export function refKey(ref: BibleRef): string {
	const code = BOOKS.find(([name]) => name === ref.book)?.[1] ?? ref.book;
	const base = `${code}.${ref.chapter}`;
	if (ref.verseFrom === undefined) return base;
	if (ref.verseTo === undefined) return `${base}.${ref.verseFrom}`;
	return `${base}.${ref.verseFrom}-${base}.${ref.verseTo}`;
}
