// The youth account's pure rules: the move check, caption prompts, take-down reasons, the
// per-account platforms and the youth lists' defaults. Placeholder words only.
import { describe, expect, it } from 'vitest';
import {
	CHANGE_NOTE_MAX,
	TAKEDOWN_REASONS,
	YOUTH_MOVE_WORDS,
	captionPrompts,
	cleanChangeNote,
	youthStatusKey,
	isTakedownReason,
	waitingForCheck,
	youthMoveCheck
} from './social-youth';
import { PLATFORMS_FOR, cleanNewPost, cleanPostEdit, isPlatformFor, platformWords } from './social';
import {
	DEFAULT_SOCIAL_LISTS,
	SOCIAL_LISTS,
	YOUTH_LISTS,
	defaultItems,
	readSocialLists,
	socialList,
	validateSocialItems
} from './social-lists';

const ok = { approve: true, safe: true, peopleChecked: true, checklistDone: true };
const none = { approve: false, safe: true, peopleChecked: true, checklistDone: true };

describe('youthMoveCheck', () => {
	it('lets anyone who can make swap Idea and Being made', () => {
		expect(youthMoveCheck('idea', 'making', none)).toBeNull();
		expect(youthMoveCheck('making', 'idea', none)).toBeNull();
	});
	it('keeps Ready, back from Ready, Posted and back from Posted for approvers', () => {
		for (const [from, to] of [
			['making', 'ready'],
			['ready', 'making'],
			['ready', 'posted'],
			['posted', 'ready']
		] as const) {
			expect(youthMoveCheck(from, to, none), `${from} to ${to}`).toBe('approve-only');
			expect(youthMoveCheck(from, to, ok), `${from} to ${to}`).toBeNull();
		}
	});
	it('wants the checklist, then the people check, then cleared pictures for Ready', () => {
		expect(youthMoveCheck('making', 'ready', { ...ok, checklistDone: false })).toBe('checklist');
		expect(youthMoveCheck('making', 'ready', { ...ok, peopleChecked: false })).toBe('people');
		expect(youthMoveCheck('making', 'ready', { ...ok, safe: false })).toBe('not-safe');
		expect(
			youthMoveCheck('making', 'ready', { ...ok, checklistDone: false, peopleChecked: false })
		).toBe('checklist');
	});
	it('moves one step at a time and says when it is already there', () => {
		expect(youthMoveCheck('idea', 'ready', ok)).toBe('not-allowed');
		expect(youthMoveCheck('making', 'posted', ok)).toBe('not-allowed');
		expect(youthMoveCheck('ready', 'ready', ok)).toBe('same');
	});
	it('keeps the words calm and plain', () => {
		expect(YOUTH_MOVE_WORDS['approve-only']).toBe(
			'An adult approver moves a youth post to Ready to post. Press Ask for a check instead.'
		);
		for (const w of Object.values(YOUTH_MOVE_WORDS)) expect(w).not.toMatch(/—|!/);
	});
});

describe('captionPrompts', () => {
	it('says nothing for a plain caption', () => {
		expect(captionPrompts('Great night with the group. See you Wednesday #youthnight')).toEqual([]);
	});
	it('prompts on an @ mention, not on an email-like word', () => {
		expect(captionPrompts('Thanks @sam for the music')).toEqual([
			'Tags and @ mentions: first names only and no tags on the youth account.'
		]);
		expect(captionPrompts('(@sam)')).toHaveLength(1);
		expect(captionPrompts('write to pat@example.com')).toEqual([]);
	});
	it('prompts on a hashtag that may name a school', () => {
		const line = 'This hashtag may name a school. The approver decides.';
		for (const t of ['#lincolnhigh', '#MiddleSchoolMinistry', '#oakacademy', '#hsfootball'])
			expect(captionPrompts(`Fun ${t}`), t).toEqual([line]);
		expect(captionPrompts('Fun #worships #youthgroup')).toEqual([]);
	});
	it('can give both lines and never blocks', () => {
		expect(captionPrompts('@sam #highschool')).toHaveLength(2);
	});
});

describe('take-downs and the approver note', () => {
	it('has the four reasons', () => {
		expect(TAKEDOWN_REASONS.map((r) => r.key)).toEqual([
			'asked-student',
			'asked-parent',
			'mistake',
			'other'
		]);
		expect(isTakedownReason('mistake')).toBe(true);
		expect(isTakedownReason('because')).toBe(false);
	});
	it('keeps the note to one line of up to 200 letters', () => {
		expect(cleanChangeNote('  Please  crop\nthe sign out ')).toBe('Please crop the sign out');
		expect(cleanChangeNote('')).toBeNull();
		expect(cleanChangeNote('x'.repeat(CHANGE_NOTE_MAX))).not.toBeNull();
		expect(cleanChangeNote('x'.repeat(CHANGE_NOTE_MAX + 1))).toBeNull();
	});
	it('waits for a check only while a card is being made', () => {
		expect(waitingForCheck({ state: 'making', checkAskedAt: 'x' })).toBe(true);
		expect(waitingForCheck({ state: 'making', checkAskedAt: null })).toBe(false);
		expect(waitingForCheck({ state: 'ready', checkAskedAt: 'x' })).toBe(false);
	});
});

describe('platforms per account', () => {
	it('gives Main Instagram and Facebook, and Youth Instagram and TikTok', () => {
		expect(PLATFORMS_FOR.main.map((p) => p.key)).toEqual(['both', 'instagram', 'facebook']);
		expect(PLATFORMS_FOR.youth.map((p) => p.key)).toEqual(['both', 'instagram', 'tiktok']);
		expect(platformWords('both')).toBe('Instagram and Facebook');
		expect(platformWords('both', 'main')).toBe('Instagram and Facebook');
		expect(platformWords('both', 'youth')).toBe('Instagram and TikTok');
		expect(platformWords('tiktok', 'youth')).toBe('TikTok');
		expect(isPlatformFor('tiktok', 'main')).toBe(false);
		expect(isPlatformFor('facebook', 'youth')).toBe(false);
	});
	it('refuses a platform outside the account, on a new card and on an edit', () => {
		const base = { title: 'Night', format: 'photo-dump', day: '' };
		const week = '2026-11-30';
		expect(cleanNewPost({ ...base, platform: 'tiktok' }, week)).toEqual({
			ok: false,
			problem: 'platform'
		});
		expect(cleanNewPost({ ...base, platform: 'tiktok' }, week, 'main').ok).toBe(false);
		expect(cleanNewPost({ ...base, platform: 'facebook' }, week, 'youth')).toEqual({
			ok: false,
			problem: 'platform'
		});
		expect(cleanNewPost({ ...base, platform: 'tiktok' }, week, 'youth').ok).toBe(true);
		expect(cleanNewPost({ ...base, platform: '' }, week, 'youth').ok).toBe(true);
		expect(cleanPostEdit({ ...base, platform: 'facebook' }, week, 'youth').ok).toBe(false);
		expect(cleanPostEdit({ ...base, platform: 'tiktok' }, week, 'main').ok).toBe(false);
		expect(cleanPostEdit({ ...base, platform: 'tiktok' }, week, 'youth').ok).toBe(true);
	});
});

describe('the youth lists', () => {
	it('adds three lists apart from the eleven Main ones, with slug social-<key>', () => {
		expect(SOCIAL_LISTS).toHaveLength(11);
		expect(YOUTH_LISTS.map((l) => l.key)).toEqual(['youth-check', 'youth-hooks', 'youth-worry']);
		for (const l of YOUTH_LISTS) {
			expect(l.slug).toBe(`social-${l.key}`);
			expect(l.youth).toBe(true);
			expect(socialList(l.key)).toBe(l);
		}
		expect(SOCIAL_LISTS.some((l) => l.youth)).toBe(false);
	});
	it('has defaults with fixed, unique ids and nothing empty', () => {
		const { youthCheck, youthHooks, youthWorry } = DEFAULT_SOCIAL_LISTS;
		expect(youthCheck.length).toBeGreaterThanOrEqual(10);
		expect(youthHooks.length).toBeGreaterThanOrEqual(6);
		expect(youthHooks.length).toBeLessThanOrEqual(8);
		expect(youthWorry.length).toBeGreaterThanOrEqual(5);
		for (const k of ['youth-check', 'youth-hooks', 'youth-worry'] as const) {
			const ids = defaultItems(k).map((i) => i.id);
			expect(new Set(ids).size).toBe(ids.length);
			expect(defaultItems(k).map((i) => i.id)).toEqual(ids);
		}
		expect(youthCheck.map((s) => s.id)).toContain('ycheck-location');
	});
	it('keeps the worry steps to roles, with no form and no names', () => {
		const words = DEFAULT_SOCIAL_LISTS.youthWorry.map((s) => `${s.text} ${s.hint}`).join(' ');
		expect(words).toMatch(/911/);
		expect(words).toMatch(/child protection lead/);
		expect(words).toMatch(/never promise to keep a worry secret/);
	});
	it('reads a published youth list over the default and validates edits', () => {
		const lists = readSocialLists({
			'youth-check': { items: [{ id: 'mine', text: 'Our own step', hint: '' }] }
		});
		expect(lists.youthCheck).toEqual([{ id: 'mine', text: 'Our own step', hint: '' }]);
		expect(lists.checklists.reel).toEqual(DEFAULT_SOCIAL_LISTS.checklists.reel);
		expect(validateSocialItems('youth-check', []).ok).toBe(false);
		expect(validateSocialItems('youth-check', [{ id: 'a', text: 'Step', hint: '' }]).ok).toBe(true);
	});
});

describe('youthStatusKey', () => {
	const base = {
		state: 'making',
		checkAsked: false,
		approved: false,
		takenDown: false,
		changeNote: ''
	};
	it('picks one calm word per card', () => {
		expect(youthStatusKey(base)).toBeNull();
		expect(youthStatusKey({ ...base, checkAsked: true })).toBe('youth-waiting');
		expect(youthStatusKey({ ...base, changeNote: 'Shorten it.' })).toBe('youth-change');
		expect(youthStatusKey({ ...base, state: 'ready', approved: true })).toBe('youth-approved');
		expect(youthStatusKey({ ...base, state: 'posted', approved: true, takenDown: true })).toBe(
			'youth-down'
		);
	});
});
