// Plain brief <-> editor document, both ways, through the ONE reader and writer in
// src/lib/shot-list.ts. Pure (no DOM). `textFromDoc(docFromText(x))` reads back as the same list
// as `x` (the round-trip spec checks old plain lists and every convention).
import { Fragment, Slice, type Node as PMNode } from 'prosemirror-model';
import { parseShotList, serializeShotList, type ShotSection } from '../shot-list.js';
import { S, shotSchema } from './schema.js';

const text = (s: string) => (s ? shotSchema.text(s) : undefined);

function nodesFor(sections: readonly ShotSection[]): PMNode[] {
	const out: PMNode[] = [];
	for (const sec of sections) {
		if (sec.heading !== null) out.push(S.heading.create(null, text(sec.heading)));
		for (const s of sec.shots) out.push(S.shot.create({ tag: s.tag, must: s.must }, text(s.text)));
	}
	return out;
}

/** The editor document for a brief. An empty brief is one empty shot to type into. */
export function docFromText(brief: string): PMNode {
	const nodes = nodesFor(parseShotList(brief));
	return S.doc.create(null, nodes.length ? nodes : [S.shot.create()]);
}

/** A slice for pasting: the same reading as a whole brief, closed at both ends. */
export function sliceFromText(pasted: string): Slice | null {
	const nodes = nodesFor(parseShotList(pasted));
	return nodes.length ? new Slice(Fragment.from(nodes), 0, 0) : null;
}

/** The plain brief for a document. Empty headings and empty shots are left out. */
export function textFromDoc(doc: PMNode): string {
	const sections: { heading: string | null; shots: ShotSection['shots'] }[] = [];
	let cur: (typeof sections)[number] | null = null;
	doc.forEach((node) => {
		const words = node.textContent.replace(/\s+/g, ' ').trim();
		// A line that ends in a colon is a heading however it was typed (the editor does this on Enter).
		const asHeading = node.type === S.heading || (!node.attrs.tag && words.endsWith(':'));
		if (asHeading) {
			const title = words.replace(/:+$/, '').trim();
			if (!title) return;
			cur = { heading: title, shots: [] };
			sections.push(cur);
			return;
		}
		if (!words) return;
		if (!cur) {
			cur = { heading: null, shots: [] };
			sections.push(cur);
		}
		cur.shots.push({
			key: '',
			tag: node.attrs.tag,
			must: !!node.attrs.must,
			text: words,
			parts: []
		});
	});
	return serializeShotList(sections);
}
