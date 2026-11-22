// A plain line diff for the history page: which lines differ between two versions of a body.
// Pure. Bodies are at most 200k characters, so a small LCS is enough once the shared top and
// bottom are trimmed; very large differences fall back to "all removed, all added".

export type DiffKind = 'same' | 'add' | 'del';

export interface DiffLine {
	kind: DiffKind;
	text: string;
}

export type DiffItem = DiffLine | { kind: 'skip'; count: number };

const MAX_CELLS = 4_000_000;

const split = (s: string): string[] => (s === '' ? [] : s.replace(/\r\n?/g, '\n').split('\n'));

/** Lines of `from` and `to` in order: `del` only in `from`, `add` only in `to`. */
export function diffLines(from: string, to: string): DiffLine[] {
	const a = split(from);
	const b = split(to);
	let top = 0;
	while (top < a.length && top < b.length && a[top] === b[top]) top++;
	let ea = a.length;
	let eb = b.length;
	while (ea > top && eb > top && a[ea - 1] === b[eb - 1]) {
		ea--;
		eb--;
	}
	const midA = a.slice(top, ea);
	const midB = b.slice(top, eb);
	const out: DiffLine[] = a.slice(0, top).map((text) => ({ kind: 'same', text }));

	if (midA.length * midB.length > MAX_CELLS) {
		out.push(...midA.map((text): DiffLine => ({ kind: 'del', text })));
		out.push(...midB.map((text): DiffLine => ({ kind: 'add', text })));
	} else {
		// lcs[i][j]: length of the longest common run of midA[i..] and midB[j..].
		const w = midB.length + 1;
		const lcs = new Uint32Array((midA.length + 1) * w);
		for (let i = midA.length - 1; i >= 0; i--) {
			for (let j = midB.length - 1; j >= 0; j--) {
				lcs[i * w + j] =
					midA[i] === midB[j]
						? lcs[(i + 1) * w + j + 1] + 1
						: Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
			}
		}
		let i = 0;
		let j = 0;
		while (i < midA.length && j < midB.length) {
			if (midA[i] === midB[j]) {
				out.push({ kind: 'same', text: midA[i] });
				i++;
				j++;
			} else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) {
				out.push({ kind: 'del', text: midA[i++] });
			} else {
				out.push({ kind: 'add', text: midB[j++] });
			}
		}
		while (i < midA.length) out.push({ kind: 'del', text: midA[i++] });
		while (j < midB.length) out.push({ kind: 'add', text: midB[j++] });
	}
	out.push(...a.slice(ea).map((text): DiffLine => ({ kind: 'same', text })));
	return out;
}

export function diffStats(lines: DiffLine[]): { added: number; removed: number } {
	let added = 0;
	let removed = 0;
	for (const l of lines) {
		if (l.kind === 'add') added++;
		else if (l.kind === 'del') removed++;
	}
	return { added, removed };
}

/**
 * Hide long unchanged stretches: keep `context` lines around every change and replace the
 * rest with one `skip` item saying how many lines were left out.
 */
export function collapseDiff(lines: DiffLine[], context = 2): DiffItem[] {
	const keep = new Array<boolean>(lines.length).fill(false);
	lines.forEach((l, i) => {
		if (l.kind === 'same') return;
		for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++)
			keep[k] = true;
	});
	const out: DiffItem[] = [];
	let skipped = 0;
	lines.forEach((l, i) => {
		if (keep[i]) {
			if (skipped) out.push({ kind: 'skip', count: skipped });
			skipped = 0;
			out.push(l);
		} else skipped++;
	});
	if (skipped) out.push({ kind: 'skip', count: skipped });
	return out;
}
