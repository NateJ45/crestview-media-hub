// The message bar's formatting choices, shared by the floating row over selected words (mouse), the
// + sheet's Format row (touch) and the keys (Ctrl+B and friends). Pure: the Composer applies them.
import { linkSelection, prefixLines, wrapSelection } from './chat-prefs.js';

export type FormatKey = 'bold' | 'italic' | 'strike' | 'code' | 'link' | 'quote' | 'ul' | 'ol';

export const FORMATS: readonly {
	key: FormatKey;
	label: string;
	glyph: string;
	icon?: 'link' | 'quote' | 'list';
	keys: string;
}[] = [
	{ key: 'bold', label: 'Bold', glyph: 'B', keys: 'Ctrl+B' },
	{ key: 'italic', label: 'Italic', glyph: 'I', keys: 'Ctrl+I' },
	{ key: 'strike', label: 'Strikethrough', glyph: 'S', keys: 'Ctrl+Shift+X' },
	{ key: 'code', label: 'Code', glyph: '</>', keys: 'Ctrl+E' },
	{ key: 'link', label: 'Link', glyph: '', icon: 'link', keys: 'Ctrl+V over words' },
	{ key: 'quote', label: 'Quote', glyph: '', icon: 'quote', keys: 'Ctrl+Shift+9' },
	{ key: 'ul', label: 'Bulleted list', glyph: '', icon: 'list', keys: 'Ctrl+Shift+8' },
	{ key: 'ol', label: 'Numbered list', glyph: '1.', keys: 'Ctrl+Shift+7' }
];

export interface Edit {
	text: string;
	start: number;
	end: number;
}

const MARKS = { bold: '**', italic: '*', strike: '~~', code: '`' } as const;

/**
 * Apply one choice to the words. A mark wraps the selection (with nothing selected, the pair and the
 * caret between); a list or quote starts on every touched line. `link` wraps the selection as
 * `[words](https://)` with the address part selected, ready to type over.
 */
export function applyFormat(key: FormatKey, text: string, start: number, end: number): Edit {
	if (key === 'bold' || key === 'italic' || key === 'strike' || key === 'code')
		return wrapSelection(text, start, end, MARKS[key]);
	if (key === 'ul' || key === 'ol' || key === 'quote') return prefixLines(text, start, end, key);
	const r = linkSelection(text, start, end, 'https://');
	return { text: r.text, start: r.start - 'https://)'.length, end: r.start - 1 };
}
