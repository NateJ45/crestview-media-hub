// The line the history keeps for a change made on the guide itself (docs/REFERENCE.md "Guides"):
// worked out from the words, so nobody has to answer "What did you change?" to fix a typo.
// It names the parts that differ by their headings and never says more than that.

export interface GuideWords {
	title: string;
	summary: string;
	body: string;
}

/** The body cut at its headings; code between fences is never read as a heading. */
function parts(body: string): Map<string, string> {
	const out = new Map<string, string>();
	let name = '';
	let lines: string[] = [];
	let fence = false;
	const keep = () => {
		const text = lines.join('\n').trim();
		// Two headings with the same words: the second keeps its own place.
		let key = name;
		for (let n = 2; out.has(key); n += 1) key = `${name} (${n})`;
		if (name || text) out.set(key, text);
	};
	for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
		if (/^\s*(```|~~~)/.test(line)) fence = !fence;
		const h = fence ? null : /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
		if (h) {
			keep();
			name = h[1].replace(/[*_`[\]]/g, '').trim();
			lines = [];
		} else lines.push(line);
	}
	keep();
	return out;
}

const named = (verb: string, names: string[]) =>
	names.map((n) => (n ? `${verb} "${n}"` : `${verb} the opening`));

/** What changed, in a few words ("" when nothing did). At most 200 characters. */
export function changeNote(before: GuideWords, after: GuideWords): string {
	const a = parts(before.body);
	const b = parts(after.body);
	const said: string[] = [];
	if (before.title.trim() !== after.title.trim()) said.push('Changed the title');
	if (before.summary.trim() !== after.summary.trim()) said.push('Changed the summary');
	said.push(
		...named(
			'Changed',
			[...b.keys()].filter((k) => a.has(k) && a.get(k) !== b.get(k))
		),
		...named(
			'Added',
			[...b.keys()].filter((k) => !a.has(k))
		),
		...named(
			'Removed',
			[...a.keys()].filter((k) => !b.has(k))
		)
	);
	if (!said.length) return '';
	const [first, ...rest] = said;
	const lower = rest.map((s) => s[0].toLowerCase() + s.slice(1));
	const line = said.length > 3 ? `Changed ${said.length} parts` : [first, ...lower].join(', ');
	return line.length > 200 ? `${line.slice(0, 197)}...` : line;
}
