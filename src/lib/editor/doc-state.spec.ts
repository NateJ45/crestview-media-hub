// The editor bar's state model: one word per state, and what each button can do.
import { describe, expect, it } from 'vitest';
import { barActions, docState, revisionWords } from './doc-state';
import type { DocStateKey } from './doc-state';

const published = { status: 'published' as const, hasChanges: false };
const ALL: DocStateKey[] = ['builtin', 'draft', 'unsaved', 'live', 'live-changes', 'archived'];

describe('revisionWords', () => {
	it('is the note somebody left, else the step in words, never its key', () => {
		expect(revisionWords({ action: 'save', note: 'Shorter steps' })).toBe('Shorter steps');
		expect(revisionWords({ action: 'create', note: '' })).toBe('Started it');
		expect(revisionWords({ action: 'publish', note: null })).toBe('Published it');
		expect(revisionWords({ action: 'moved' })).toBe('Changed it');
	});
});

describe('docState', () => {
	it('says Built-in when only the code default exists', () => {
		const s = docState({ doc: null, dirty: false });
		expect(s.key).toBe('builtin');
		expect(s.label).toBe('Built-in');
		expect(s.tone).toBe('neutral');
	});

	it('says Draft for a saved draft', () => {
		const s = docState({ doc: { status: 'draft', hasChanges: false }, dirty: false });
		expect(s).toMatchObject({ key: 'draft', label: 'Draft', tone: 'info' });
	});

	it('says Live, or Live with unpublished changes', () => {
		expect(docState({ doc: published, dirty: false })).toMatchObject({ key: 'live', tone: 'ok' });
		const s = docState({ doc: { status: 'published', hasChanges: true }, dirty: false });
		expect(s).toMatchObject({ key: 'live-changes', tone: 'warn' });
		expect(s.label).toContain('Live');
	});

	it('says Unsaved changes whenever the editor is dirty, over every other state', () => {
		for (const doc of [
			null,
			{ status: 'draft' as const, hasChanges: false },
			published,
			{ status: 'published' as const, hasChanges: true }
		]) {
			expect(docState({ doc, dirty: true }).key).toBe('unsaved');
		}
	});

	it('lets the archive win over unsaved words', () => {
		const s = docState({ doc: { status: 'archived', hasChanges: false }, dirty: true });
		expect(s.key).toBe('archived');
		expect(s.label).toBe('Archived');
	});

	it('says what readers see after an archive, by whether a built-in exists', () => {
		const doc = { status: 'archived' as const, hasChanges: false };
		expect(docState({ doc, dirty: false }).sentence).toContain('built-in');
		expect(docState({ doc, dirty: false, hasBuiltIn: false }).sentence).toContain('no longer see');
	});

	it('words every state and never uses an em-dash', () => {
		const cases = [
			docState({ doc: null, dirty: false }),
			docState({ doc: { status: 'draft', hasChanges: false }, dirty: false }),
			docState({ doc: null, dirty: true }),
			docState({ doc: published, dirty: false }),
			docState({ doc: { status: 'published', hasChanges: true }, dirty: false }),
			docState({ doc: { status: 'archived', hasChanges: false }, dirty: false })
		];
		expect(new Set(cases.map((c) => c.key)).size).toBe(6);
		for (const c of cases) {
			expect(c.label).toBeTruthy();
			expect(c.sentence).toBeTruthy();
			expect(c.label + c.sentence).not.toContain('—');
		}
	});
});

describe('barActions', () => {
	it('unsaved: save and publish are on', () => {
		const a = barActions('unsaved');
		expect(a.saveDraft.enabled).toBe(true);
		expect(a.publish.enabled).toBe(true);
		expect(a.preview.enabled).toBe(true);
	});

	it('builtin: nothing to save or publish, with a reason', () => {
		const a = barActions('builtin');
		expect(a.saveDraft).toMatchObject({ enabled: false, reason: 'Nothing new to save.' });
		expect(a.publish).toMatchObject({ enabled: false, reason: 'Change something first.' });
	});

	it('draft: publish is on, save is off', () => {
		const a = barActions('draft');
		expect(a.saveDraft.enabled).toBe(false);
		expect(a.publish.enabled).toBe(true);
	});

	it('live: publish is off because it is already live', () => {
		const a = barActions('live');
		expect(a.publish.enabled).toBe(false);
		expect(a.publish.reason).toBe('Already live. Change something first.');
	});

	it('live-changes: publish is on, save is off', () => {
		const a = barActions('live-changes');
		expect(a.publish.enabled).toBe(true);
		expect(a.saveDraft.enabled).toBe(false);
	});

	it('archived: save and publish are off, preview still works', () => {
		const a = barActions('archived');
		expect(a.saveDraft.enabled).toBe(false);
		expect(a.publish.enabled).toBe(false);
		expect(a.publish.reason).toContain('Archived');
		expect(a.preview.enabled).toBe(true);
	});

	it('someone who cannot publish never gets Publish, but can still save', () => {
		for (const k of ALL) {
			const a = barActions(k, { canPublish: false });
			expect(a.publish.enabled).toBe(false);
		}
		expect(barActions('unsaved', { canPublish: false }).publish.reason).toBe(
			'Someone who can publish needs to do this.'
		);
		expect(barActions('unsaved', { canPublish: false }).saveDraft.enabled).toBe(true);
	});

	it('turns Publish off with the given reason before the capability rule', () => {
		const a = barActions('draft', { publishBlocked: 'Fill in the course details first.' });
		expect(a.publish).toEqual({ enabled: false, reason: 'Fill in the course details first.' });
		const b = barActions('unsaved', { canPublish: false, publishBlocked: 'Not ready.' });
		expect(b.publish.reason).toBe('Not ready.');
		expect(b.saveDraft.enabled).toBe(true);
		expect(barActions('draft', {}).publish.enabled).toBe(true);
	});

	it('a screen with no preview gets a disabled Preview with a reason, in every state', () => {
		for (const k of ALL) {
			const a = barActions(k, { hasPreview: false });
			expect(a.preview.enabled).toBe(false);
			expect(a.preview.reason).not.toBe('');
		}
	});

	it('every disabled action carries a reason and every enabled one none', () => {
		for (const k of ALL) {
			for (const act of Object.values(barActions(k))) {
				expect(act.enabled ? act.reason === '' : act.reason !== '').toBe(true);
			}
		}
	});
});
