// The shared block editor's public API. A feature imports from '#lib/editor/index.js':
//   - BlockEditor: write (formatted as you type, or plain Markdown); Markdown is the stored form.
//   - BlockBody: show a parsed Markdown body (Svelte elements only, never {@html}).
//   - SaveSheet + useUnsavedGuard: the "What did you change?" sheet and the leave-without-saving guard.
//   - parseWiki, plainText, sections: the Markdown dialect, parsed with the `marked` lexer.
//   - BLOCKS / BlockId: the block registry, for choosing a subset with BlockEditor's `blocks`.
// Never reach into rich/ from a feature: it is the editor's own ProseMirror layer.
export { default as BlockEditor } from './BlockEditor.svelte';
export { default as BlockBody } from './BlockBody.svelte';
export { default as SaveSheet } from './SaveSheet.svelte';
export { useUnsavedGuard } from './unsaved.svelte.js';
export { autogrow } from './autogrow.js';
export { ALL_BLOCKS, BLOCKS } from './registry.js';
export type { BlockDef, BlockId, LinkChoice, UploadedPicture } from './registry.js';
export { parseWiki, plainText, sections, safeImageUrl, safeLinkUrl, slugify } from './markdown.js';
export { SAVE_WORDS, QUICK_NOTES, saveState } from './mode.js';
export type { SaveState } from './mode.js';
export type { Block, CalloutVariant, DocHeading, DocSection, Inline, ParsedDoc } from './types.js';
export { barActions, docState } from './doc-state.js';
export type {
	BarAction,
	BarActions,
	DocState,
	DocStateInput,
	DocStateKey,
	DocTone
} from './doc-state.js';
export { QUICK_NOTES_BY_KIND, quickNotesFor } from './mode.js';
export type { EditorKind } from './mode.js';
