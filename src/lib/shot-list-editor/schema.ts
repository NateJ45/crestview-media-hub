// The shot list editor's own tiny ProseMirror schema (docs/DESIGN.md "Shot lists"): a document of
// headings and shots, each holding plain text. A shot carries its tag (photo, video, both, detail
// or none) and whether it is a must-have as attributes, never as text, so the line the person types
// stays their words. Nothing here is the guide editor's: no marks, no lists, no pictures. Pure (no
// DOM), so the specs run it in Node. The stored format stays the plain brief
// (src/lib/shot-list.ts `serializeShotList`).
import { Schema, type DOMOutputSpec } from 'prosemirror-model';
import { SHOT_TAGS, type ShotTag } from '../shot-list.js';

export const shotSchema = new Schema({
	nodes: {
		doc: { content: '(heading | shot)+' },
		/** A section heading: "Fellowship 4:00" (the colon is added when it is saved). */
		heading: {
			content: 'text*',
			group: 'block',
			defining: true,
			parseDOM: [{ tag: 'h4' }],
			toDOM: (): DOMOutputSpec => ['h4', { class: 'sle-heading' }, 0]
		},
		/** One shot. The chip and the star are drawn by the node view from the attributes. */
		shot: {
			content: 'text*',
			group: 'block',
			defining: true,
			attrs: {
				tag: { default: null as ShotTag | null },
				must: { default: false }
			},
			parseDOM: [
				{
					tag: 'div.sle-shot',
					getAttrs: (d) => {
						const el = d as HTMLElement;
						const tag = el.getAttribute('data-tag');
						return {
							tag: SHOT_TAGS.includes(tag as ShotTag) ? tag : null,
							must: el.getAttribute('data-must') === 'true'
						};
					}
				}
			],
			toDOM: (n): DOMOutputSpec => [
				'div',
				{ class: 'sle-shot', 'data-tag': n.attrs.tag ?? '', 'data-must': String(n.attrs.must) },
				0
			]
		},
		text: { group: 'inline' }
	}
});

export const S = shotSchema.nodes;
