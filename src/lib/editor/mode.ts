// Small pure helpers for a focused writing screen: the save state in words, shortcut labels
// for the tooltips and the help sheet, and the "What did you change?" quick answers.

export type SaveState = 'saved' | 'saving' | 'unsaved' | 'empty';

/** Which save state to show. A new guide with nothing typed is 'empty', not "Saved". */
export function saveState(o: { dirty: boolean; submitting: boolean; isNew: boolean }): SaveState {
	if (o.submitting) return 'saving';
	if (o.dirty) return 'unsaved';
	return o.isNew ? 'empty' : 'saved';
}

export const SAVE_WORDS: Record<SaveState, string> = {
	saved: 'Saved',
	saving: 'Saving',
	unsaved: 'Not saved yet',
	empty: 'Not saved yet'
};

/** True on a Mac or an iPad, where the shortcut key is Command. */
export const isApple = (platform: string) => /mac|iphone|ipad|ipod/i.test(platform);

/** "Ctrl+B" or "Cmd+B" (words, not symbols, so everyone can read it). */
export const shortcut = (key: string, apple: boolean) =>
	`${apple ? 'Cmd' : 'Ctrl'}+${key.toUpperCase()}`;

export const SHORTCUTS = [
	{ key: 'b', label: 'Bold' },
	{ key: 'i', label: 'Italic' },
	{ key: 'k', label: 'Link' },
	{ key: 's', label: 'Save' }
] as const;

/** One tap answers for "What did you change?" (the person can still type their own). */
export const QUICK_NOTES = [
	'Fixed a typo',
	'Updated the steps',
	'Added a picture',
	'Added a tip or a warning',
	'New information'
] as const;

export type EditorKind =
	| 'guide'
	| 'job'
	| 'links'
	| 'glossary'
	| 'verses'
	| 'staff'
	| 'shoot-template'
	| 'shoot-reminder'
	| 'social'
	| 'brand'
	| 'order'
	| 'settings'
	| 'page'
	| 'checklist'
	| 'news'
	| 'email'
	| 'pack'
	| 'path'
	| 'meeting'
	| 'media';

/** The list used when a screen names no kind. */
export const GENERIC_NOTES = ['Fixed a typo', 'Clearer words', 'New information'] as const;

/** Quick answers that fit what is being edited, so the choices are never about something else. */
export const QUICK_NOTES_BY_KIND: Record<EditorKind, readonly string[]> = {
	guide: QUICK_NOTES,
	job: ['Fixed a typo', 'Clearer words', 'Shorter', 'New time or day'],
	links: ['Added a link', 'Fixed a link', 'Removed an old link', 'Changed the order'],
	glossary: ['Added a term', 'Clearer meaning', 'Fixed a link', 'Fixed a typo'],
	staff: ['Added someone', 'New job title', 'New email', 'Fixed a typo'],
	'shoot-template': [
		'Added a template',
		'Changed a shot list',
		'Fixed a typo',
		'Changed the order'
	],
	'shoot-reminder': ['Changed a prep tip', 'Clearer words', 'Fixed a typo', 'New season tips'],
	verses: ['Added a verse', 'Changed the order', 'Fixed a typo', 'Other translation'],
	brand: ['Added a colour', 'New logo file', 'New font link', 'Clearer words'],
	social: ['Added a step', 'Removed a step', 'Clearer words', 'Changed the order'],
	order: ['Changed the order', 'Added an item', 'Updated a cue', 'Fixed a typo'],
	settings: ['Turned something on or off', 'New form link', 'Marked as checked', 'Fixed a link'],
	page: ['Fixed a typo', 'Clearer words', 'New picture', 'Changed a link', 'New information'],
	checklist: ['Added a step', 'Removed a step', 'Clearer step', 'Changed the order'],
	news: ['Fixed a typo', 'New date or time', 'Clearer words', 'New information'],
	email: ['Fixed a typo', 'Friendlier words', 'Shorter', 'Clearer subject'],
	pack: ['Fixed a typo', 'New directions', 'Clearer words', 'New information'],
	path: ['Added a step', 'Removed a step', 'Changed the order', 'Clearer words'],
	meeting: ['New date or time', 'New place', 'Updated the agenda', 'Fixed a typo'],
	media: ['Fixed a caption', 'New picture', 'Release ticked', 'Fixed a typo']
};

/** The quick answers for a kind, or the generic list when there is none. */
export const quickNotesFor = (kind?: EditorKind): readonly string[] =>
	kind ? QUICK_NOTES_BY_KIND[kind] : GENERIC_NOTES;
