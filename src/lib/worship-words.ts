// The planner's own words for each item of the run of service (2026-12-02): the lines of her
// document between that item's heading and the next one, cut out of the stored full text
// (worship-text.ts) exactly as written. Nothing is reworded, summarised or added.
//
// The cut is made when the page loads, from the stored text and the stored items, so an order
// read before this existed shows its words with no re-read, and "Read again" refreshes both.
// Rules:
//   - An item's heading is looked for at the start of a line (for an order the AI reader read,
//     anywhere in a line, since that is where its headings may come from).
//   - Items keep the document's order. When a heading could sit on more than one line, the
//     places that let the most items be found are used, so one stray match cannot push every
//     later item off its words.
//   - An item whose heading is not found has no words; its lines stay with the item before.
//   - Words stop at a ruled line (a row of dots or dashes): what follows a rule belongs to no
//     item and is only in the Document view, like everything above the first item.
//   - A layout this cannot follow gives "no words" for every item. It never throws.

/** A ruled line across the page: the end of the run in the planner's layouts. */
const RULE = /^[.…_\-=*\s]{6,}$/;

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The most places one heading is tried at (a short word can sit in many lines). */
const MAX_PLACES = 12;

/** Does this line's first piece start with the heading, and stop there? */
function startsWith(piece: string, heading: string): boolean {
	if (piece.length < heading.length) return false;
	const rest = piece.slice(heading.length);
	const stops = !rest || /^\s*[(:[\-–—]/.test(rest);
	if (piece.startsWith(heading)) {
		// A title can follow closely ("ANTHEM Come Thou Fount"), but more capitals mean a longer
		// heading ("SONG" is not "SONG OF PRAISE").
		return stops || /^\s+(?![A-Z][A-Z'’&/-])\S/.test(rest);
	}
	const head = piece.slice(0, heading.length);
	return stops && head.toUpperCase() === heading.toUpperCase();
}

/**
 * The words under each item, in the items' order: the lines between its heading and the next
 * item's, as the stored text has them (a tab between pieces, a table row starting with a tab),
 * or null when the item has none or its heading was not found.
 */
export function itemWords(
	text: string | null | undefined,
	items: readonly { heading: string }[],
	/** Headings may sit anywhere in a line (an order the AI reader picked out). */
	loose = false
): (string | null)[] {
	const none = items.map(() => null);
	try {
		if (!text || !items.length) return none;
		const lines = text.split('\n');
		const firsts = lines.map((l) => (l.startsWith('\t') ? '' : squash(l.split('\t')[0] ?? '')));
		const whole = loose ? lines.map((l) => squash(l).toLowerCase()) : [];

		// Every line each item's heading could be.
		const places = items.map((it) => {
			const heading = squash(it.heading ?? '');
			if (heading.length < 3) return [];
			const at: number[] = [];
			for (let i = 0; i < lines.length && at.length < MAX_PLACES; i++)
				if (firsts[i] && startsWith(firsts[i], heading)) at.push(i);
			if (!at.length && loose) {
				const h = heading.toLowerCase();
				for (let i = 0; i < lines.length && at.length < MAX_PLACES; i++)
					if (whole[i].includes(h)) at.push(i);
			}
			return at;
		});

		// The longest run of items in document order, the earliest lines winning a tie.
		const score = places.map((p) => p.map(() => 1));
		const next = places.map((p) => p.map((): [number, number] | null => null));
		for (let i = items.length - 1; i >= 0; i--) {
			for (let k = 0; k < places[i].length; k++) {
				for (let j = i + 1; j < items.length; j++) {
					for (let m = 0; m < places[j].length; m++) {
						if (places[j][m] <= places[i][k]) continue;
						if (score[j][m] + 1 > score[i][k]) {
							score[i][k] = score[j][m] + 1;
							next[i][k] = [j, m];
						}
					}
				}
			}
		}
		let start: [number, number] | null = null;
		for (let i = 0; i < items.length; i++)
			for (let k = 0; k < places[i].length; k++)
				if (!start || score[i][k] > score[start[0]][start[1]]) start = [i, k];

		const out: (string | null)[] = [...none];
		for (let at = start; at; at = next[at[0]][at[1]]) {
			const [i, k] = at;
			const after = next[i][k];
			const end = after ? places[after[0]][after[1]] : lines.length;
			const body: string[] = [];
			for (let l = places[i][k] + 1; l < end; l++) {
				if (RULE.test(squash(lines[l])) && squash(lines[l])) break;
				body.push(lines[l]);
			}
			while (body.length && !body[0].trim()) body.shift();
			while (body.length && !body[body.length - 1].trim()) body.pop();
			out[i] = body.length ? body.join('\n') : null;
		}
		return out;
	} catch {
		return none;
	}
}

/** How many lines of words an item has (gaps not counted), for the fold's label. */
export function wordLines(words: string | null | undefined): number {
	return words ? words.split('\n').filter((l) => l.trim()).length : 0;
}
