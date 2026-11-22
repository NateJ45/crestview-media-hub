// Types of the shared block editor: the AST that a Markdown body parses into, which the
// reader (BlockBody.svelte) renders with Svelte elements, never as raw HTML, and the
// editor (rich/) maps to and from its ProseMirror document. No server imports here.

export type Inline =
	| { t: 'text'; text: string }
	| { t: 'strong'; children: Inline[] }
	| { t: 'em'; children: Inline[] }
	| { t: 'code'; text: string }
	| { t: 'link'; href: string; children: Inline[] }
	| { t: 'br' };

export type CalloutVariant = 'tip' | 'warning' | 'fix' | 'note';

export type Block =
	| { t: 'heading'; level: 2 | 3 | 4; id: string; children: Inline[] }
	| { t: 'p'; children: Inline[] }
	| { t: 'list'; ordered: boolean; start: number; items: Block[][] }
	/** A top-level numbered list: the reader can tick each step off. */
	| { t: 'steps'; items: Block[][] }
	| { t: 'callout'; variant: CalloutVariant; title: string | null; blocks: Block[] }
	| { t: 'details'; summary: string; blocks: Block[] }
	| { t: 'image'; src: string; alt: string }
	| { t: 'video'; id: string }
	| {
			t: 'table';
			header: Inline[][];
			rows: Inline[][][];
			align: ('left' | 'center' | 'right' | null)[];
	  }
	| { t: 'code'; lang: string; text: string }
	| { t: 'quote'; blocks: Block[] }
	| { t: 'hr' };

export interface DocHeading {
	id: string;
	text: string;
	level: 2 | 3 | 4;
}

export interface ParsedDoc {
	blocks: Block[];
	headings: DocHeading[];
}

/** A heading-sized chunk of text for search. `heading` is absent for the intro. */
export interface DocSection {
	heading?: string;
	anchor?: string;
	text: string;
}
