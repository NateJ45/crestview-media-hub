// Turns a verse reference as people write it ("Colossians 3:23-24", "Psalm 90:17") into the
// passage id API.Bible asks for ("COL.3.23-COL.3.24"). Pure; null when the reference is not one
// it can read for certain (a whole chapter, a range across chapters, an unknown book), so the
// caller keeps the built-in wording instead of fetching the wrong words.

const BOOKS: Record<string, string> = {
	genesis: 'GEN',
	exodus: 'EXO',
	leviticus: 'LEV',
	numbers: 'NUM',
	deuteronomy: 'DEU',
	joshua: 'JOS',
	judges: 'JDG',
	ruth: 'RUT',
	'1 samuel': '1SA',
	'2 samuel': '2SA',
	'1 kings': '1KI',
	'2 kings': '2KI',
	'1 chronicles': '1CH',
	'2 chronicles': '2CH',
	ezra: 'EZR',
	nehemiah: 'NEH',
	esther: 'EST',
	job: 'JOB',
	psalm: 'PSA',
	psalms: 'PSA',
	proverbs: 'PRO',
	ecclesiastes: 'ECC',
	'song of songs': 'SNG',
	'song of solomon': 'SNG',
	isaiah: 'ISA',
	jeremiah: 'JER',
	lamentations: 'LAM',
	ezekiel: 'EZK',
	daniel: 'DAN',
	hosea: 'HOS',
	joel: 'JOL',
	amos: 'AMO',
	obadiah: 'OBA',
	jonah: 'JON',
	micah: 'MIC',
	nahum: 'NAM',
	habakkuk: 'HAB',
	zephaniah: 'ZEP',
	haggai: 'HAG',
	zechariah: 'ZEC',
	malachi: 'MAL',
	matthew: 'MAT',
	mark: 'MRK',
	luke: 'LUK',
	john: 'JHN',
	acts: 'ACT',
	romans: 'ROM',
	'1 corinthians': '1CO',
	'2 corinthians': '2CO',
	galatians: 'GAL',
	ephesians: 'EPH',
	philippians: 'PHP',
	colossians: 'COL',
	'1 thessalonians': '1TH',
	'2 thessalonians': '2TH',
	'1 timothy': '1TI',
	'2 timothy': '2TI',
	titus: 'TIT',
	philemon: 'PHM',
	hebrews: 'HEB',
	james: 'JAS',
	'1 peter': '1PE',
	'2 peter': '2PE',
	'1 john': '1JN',
	'2 john': '2JN',
	'3 john': '3JN',
	jude: 'JUD',
	revelation: 'REV'
};

/** "Genesis 1" to "GEN.1" (a whole chapter, fetched through API.Bible's chapters door); null when unsure. */
export function chapterIdOf(ref: string): string | null {
	const m = /^\s*(.+?)\s+(\d{1,3})\s*$/.exec(ref);
	if (!m) return null;
	const book = BOOKS[m[1].toLowerCase().replace(/\s+/g, ' ')];
	return book ? `${book}.${m[2]}` : null;
}

/** The id to fetch for a reference: a verse or range (`COL.3.23-COL.3.24`) or a chapter (`GEN.1`). */
export function bibleIdOf(ref: string): string | null {
	return passageIdOf(ref) ?? chapterIdOf(ref);
}

/** "Colossians 3:23-24" to "COL.3.23-COL.3.24"; null when unsure. */
export function passageIdOf(ref: string): string | null {
	const m = /^\s*(.+?)\s+(\d{1,3}):(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*$/.exec(ref);
	if (!m) return null;
	const book = BOOKS[m[1].toLowerCase().replace(/\s+/g, ' ')];
	if (!book) return null;
	const [chapter, from, to] = [m[2], m[3], m[4]];
	if (!to) return `${book}.${chapter}.${from}`;
	if (Number(to) <= Number(from)) return null;
	return `${book}.${chapter}.${from}-${book}.${chapter}.${to}`;
}
