// The one state model for every content editor's action bar (DESIGN.md "Editor action bar").
// Pure: the bar, the inspector and the tests all read it, so a screen never words its own
// state. A state is always a word; the tone is extra.

export type DocStateKey = 'builtin' | 'draft' | 'unsaved' | 'live' | 'live-changes' | 'archived';

export type DocTone = 'neutral' | 'info' | 'ok' | 'warn';

export interface DocStateInput {
	/** The stored document, or null when only the code default (the built-in copy) exists. */
	doc: { status: 'draft' | 'published' | 'archived'; hasChanges: boolean } | null;
	/** The editor holds words that are not saved. */
	dirty: boolean;
	/** The thing has a code default to fall back to (job wording, links, order, settings). */
	hasBuiltIn?: boolean;
}

export interface DocState {
	key: DocStateKey;
	/** The badge word: "Built-in", "Draft", "Unsaved changes", "Live", ... */
	label: string;
	tone: DocTone;
	/** One plain sentence on what readers see right now. */
	sentence: string;
}

const STATES: Record<DocStateKey, Omit<DocState, 'key'>> = {
	builtin: {
		label: 'Built-in',
		tone: 'neutral',
		sentence: 'Readers see the built-in words. Nothing has been changed here yet.'
	},
	draft: {
		label: 'Draft',
		tone: 'info',
		sentence: 'Saved as a draft. Readers do not see it until it is published.'
	},
	unsaved: {
		label: 'Unsaved changes',
		tone: 'warn',
		sentence: 'You have changes that are not saved yet.'
	},
	live: { label: 'Live', tone: 'ok', sentence: 'Readers see exactly this.' },
	'live-changes': {
		label: 'Live, with unpublished changes',
		tone: 'warn',
		sentence: 'Readers see the published copy. Your saved changes are waiting to be published.'
	},
	archived: {
		label: 'Archived',
		tone: 'neutral',
		sentence: 'Put away. Readers see the built-in words.'
	}
};

/** The worded state for the badge. Unsaved words win over everything but the archive. */
export function docState({ doc, dirty, hasBuiltIn = true }: DocStateInput): DocState {
	let key: DocStateKey;
	if (doc?.status === 'archived') key = 'archived';
	else if (dirty) key = 'unsaved';
	else if (!doc) key = 'builtin';
	else if (doc.status === 'draft') key = 'draft';
	else key = doc.hasChanges ? 'live-changes' : 'live';
	const s = STATES[key];
	const sentence =
		key === 'archived' && !hasBuiltIn ? 'Put away. Readers no longer see it.' : s.sentence;
	return { key, ...s, sentence };
}

export interface BarAction {
	enabled: boolean;
	/** Why it is off, in words (shown beside the bar and read with the button). */
	reason: string;
}

export interface BarActions {
	saveDraft: BarAction;
	publish: BarAction;
	/** Null on a screen with no preview: the bar leaves the button out. */
	preview: BarAction | null;
}

const on: BarAction = { enabled: true, reason: '' };
const off = (reason: string): BarAction => ({ enabled: false, reason });

/**
 * What the three bar buttons can do in a state. `canPublish` is the person's capability;
 * `hasPreview` says whether the screen has a preview at all. `publishBlocked` is a reason the
 * words cannot go live yet (an incomplete form); it turns Publish off before any other rule.
 */
export function barActions(
	state: DocStateKey,
	{
		canPublish = true,
		hasPreview = true,
		publishBlocked
	}: { canPublish?: boolean; hasPreview?: boolean; publishBlocked?: string } = {}
): BarActions {
	if (state === 'archived') {
		const why = 'Archived. Bring it back first.';
		return { saveDraft: off(why), publish: off(why), preview: hasPreview ? on : null };
	}
	const saveDraft = state === 'unsaved' ? on : off('Nothing new to save.');
	let publish: BarAction;
	if (publishBlocked) publish = off(publishBlocked);
	else if (!canPublish) publish = off('Someone who can publish needs to do this.');
	else if (state === 'unsaved' || state === 'draft' || state === 'live-changes') publish = on;
	else if (state === 'live') publish = off('Already live. Change something first.');
	else publish = off('Change something first.');
	return { saveDraft, publish, preview: hasPreview ? on : null };
}

/** What happened to a document, for its history: the note somebody left, else the step in words. */
const DONE: Record<string, string> = {
	create: 'Started it',
	save: 'Saved a draft',
	publish: 'Published it',
	restore: 'Brought an older one back',
	archive: 'Archived it',
	unarchive: 'Brought it back'
};
export const revisionWords = (r: { action: string; note?: string | null }): string =>
	r.note || DONE[r.action] || 'Changed it';
