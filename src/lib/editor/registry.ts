// The block registry: every block and format the editor can offer, in one list. The toolbar,
// the "Boxes" and "More" menus and the "/" menu in BlockEditor all read their labels, icons
// and search words from here, so a block is named once. What each one DOES (the Markdown
// edit and the ProseMirror command) lives in BlockEditor, keyed by the same id.
//
// `blocks` on BlockEditor picks a subset of these ids. It limits what the editor OFFERS, not
// what Markdown may contain: a page written elsewhere still opens and saves unchanged.
import type { ToolName } from './ToolIcon.svelte';

export type BlockId =
	| 'heading'
	| 'small'
	| 'bullets'
	| 'steps'
	| 'tip'
	| 'careful'
	| 'fix'
	| 'note'
	| 'expand'
	| 'table'
	| 'picture'
	| 'video'
	| 'guide'
	| 'line'
	| 'bold'
	| 'italic'
	| 'link'
	| 'undo'
	| 'redo';

export interface BlockDef {
	id: BlockId;
	/** The full name: tooltips, menus and the "/" menu. */
	label: string;
	/** A shorter word for the toolbar button itself. */
	short?: string;
	icon: ToolName;
	/** Keyboard shortcut letter (with Ctrl or Cmd), where there is one. */
	key?: string;
	/** Extra words people might type in the "/" menu. Present only on blocks that menu offers. */
	keywords?: string;
}

/** Order matters: the "/" menu lists the entries that have `keywords` in this order. */
export const BLOCKS: readonly BlockDef[] = [
	{ id: 'heading', icon: 'heading', label: 'Heading', keywords: 'title h2' },
	{ id: 'small', icon: 'heading-small', label: 'Smaller heading', keywords: 'subheading h3' },
	{
		id: 'bullets',
		icon: 'bullets',
		label: 'Bulleted list',
		short: 'List',
		keywords: 'bullets points'
	},
	{
		id: 'steps',
		icon: 'steps',
		label: 'Numbered steps',
		short: 'Steps',
		keywords: 'numbered list 1 2 3'
	},
	{ id: 'tip', icon: 'tip', label: 'Tip', keywords: 'box hint' },
	{ id: 'careful', icon: 'careful', label: 'Careful', keywords: 'box warning danger' },
	{
		id: 'fix',
		icon: 'fix',
		label: 'If this goes wrong',
		keywords: 'box problem trouble fix'
	},
	{ id: 'note', icon: 'note', label: 'Good to know', keywords: 'box note info' },
	{ id: 'expand', icon: 'expand', label: 'Expandable section', keywords: 'details more hide' },
	{ id: 'table', icon: 'table', label: 'Table', keywords: 'grid columns rows' },
	{ id: 'picture', icon: 'picture', label: 'Picture', keywords: 'photo image' },
	{ id: 'video', icon: 'video', label: 'Video', keywords: 'youtube' },
	{ id: 'guide', icon: 'guide', label: 'Link to a guide', keywords: 'link page' },
	{ id: 'line', icon: 'line', label: 'Dividing line', keywords: 'rule divider separator' },
	{ id: 'bold', icon: 'bold', label: 'Bold', key: 'b' },
	{ id: 'italic', icon: 'italic', label: 'Italic', key: 'i' },
	{ id: 'link', icon: 'link', label: 'Link', key: 'k' },
	{ id: 'undo', icon: 'undo', label: 'Undo', key: 'z' },
	{ id: 'redo', icon: 'redo', label: 'Redo' }
];

/** A page the "Link to a guide" block can link to. `href` is the address that goes in the link. */
export interface LinkChoice {
	id: string;
	title: string;
	href: string;
	/** How far to indent it in the list (a tree of pages). */
	depth?: number;
}

/** What the media picker hook (BlockEditor's `upload`) hands back for a stored picture. */
export interface UploadedPicture {
	src: string;
	alt?: string;
	width?: number;
	height?: number;
}

/** Every id, the default for BlockEditor's `blocks`. */
export const ALL_BLOCKS: readonly BlockId[] = BLOCKS.map((b) => b.id);
