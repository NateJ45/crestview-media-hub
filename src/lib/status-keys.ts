// The keys over lists whose status chips show their glyph alone on a phone (`StatusChip short`,
// `StatusKey`; Nathan 2026-12-11, DESIGN.md "Icon-only status on phones"). One list per kind of
// chip, so the key and the chips never disagree.

export type KeyItem = {
	state?: string;
	label?: string;
	tone?: 'neutral' | 'info' | 'ok' | 'warn';
	icon?: string;
};

/** `TrainingChip`: Trained and Learning ("Not trained" keeps its words). */
export const TRAINING_KEY: KeyItem[] = [
	{ state: 'state-done', label: 'Trained' },
	{ state: 'state-learning', label: 'Learning' }
];

/** Content rows (`ListIndex`): live, built-in words, or changes not live yet. */
export const CONTENT_KEY: KeyItem[] = [
	{ state: 'state-live', label: 'Live' },
	{ state: 'state-built-in', label: 'Built-in' },
	{ state: 'state-unpublished', label: 'Changes not live' }
];

/** The media library's tiles. */
export const MEDIA_KEY: KeyItem[] = [
	{ state: 'state-release-on-file' },
	{ state: 'state-needs-release' },
	{ state: 'state-needs-details' },
	{ state: 'state-held' },
	{ state: 'state-archived' }
];

/** People: on the rota or off it. */
export const ROTA_KEY: KeyItem[] = [{ state: 'state-on-rota' }, { state: 'state-off-rota' }];

/** Help cards still being written. */
export const DRAFT_KEY: KeyItem[] = [{ state: 'state-draft-to-check' }];
