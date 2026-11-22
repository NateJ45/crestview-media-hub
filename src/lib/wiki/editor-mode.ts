// Small pure helpers for the focused writing screen (/admin/wiki/<id>): the save state in
// words, shortcut labels for the tooltips and the help sheet, the "What did you change?"
// quick answers, and the one-line summary of Page details.
import { AREAS, JOBS } from './types';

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

/** Page details in one quiet line, for the button that opens the drawer. */
export function detailsLine(d: { area: string; jobs: string[]; ask: string }): string {
	const parts: string[] = [];
	const area = AREAS.find((a) => a.id === d.area)?.label;
	if (area) parts.push(area);
	const jobs = JOBS.filter((j) => d.jobs.includes(j.id)).map((j) => j.label);
	if (jobs.length) parts.push(jobs.join(', '));
	if (d.ask.trim()) parts.push(`Ask ${d.ask.trim()}`);
	return parts.length ? parts.join(' · ') : 'Section, jobs, search words, who to ask';
}
