import { describe, expect, it } from 'vitest';
import {
	ACTION_VERBS,
	LOGS_NOT_HERE,
	changeSentence,
	historySentence,
	sundayWords,
	systemChips,
	whoWords
} from './history-words.js';

const ACTIONS = ['create', 'save', 'publish', 'restore', 'archive', 'unarchive'];

describe('history sentences', () => {
	it('has a verb for every revision action', () => {
		for (const a of ACTIONS) expect(ACTION_VERBS[a]).toBeTruthy();
	});
	it('reads as who, verb, thing with first names only', () => {
		expect(
			historySentence({ action: 'publish', editedBy: 'Sam Rivera' }, { thing: 'Home page' })
		).toBe('Sam published Home page');
		expect(historySentence({ action: 'restore', editedBy: 'Pat' }, { thing: 'Home page' })).toBe(
			'Pat brought back an older version of Home page'
		);
	});
	it('lets a page keep its own wording', () => {
		expect(
			historySentence(
				{ action: 'publish', editedBy: 'Jordan' },
				{ words: { publish: 'Went live' } }
			)
		).toBe('Jordan went live');
	});
	it('never shows an address or a full name', () => {
		expect(whoWords('sam@example.org')).toBe('Someone');
		expect(whoWords('Sam Rivera')).toBe('Sam');
		expect(whoWords('(app)')).toBe('The hub');
		expect(whoWords('')).toBe('Someone');
		expect(historySentence({ action: 'save', editedBy: 'x@y.z' })).toBe('Someone saved');
	});
	it('words an unknown action plainly', () => {
		expect(historySentence({ action: 'zzz', editedBy: 'Sam' })).toBe('Sam made a change');
	});
});

describe('Schedule changes log', () => {
	it('words a fill', () => {
		expect(
			changeSentence({
				by: 'Jordan Lee',
				job: 'Camera',
				date: '2026-12-13',
				was: '',
				now: 'Sam Rivera'
			})
		).toBe('Jordan put Sam on Camera, Sun, Dec 13 (was nobody)');
	});
	it('words a swap, a removal and a clear', () => {
		expect(
			changeSentence({
				by: 'Jordan',
				job: 'Sound',
				date: '2026-12-13',
				was: 'Pat Hale',
				now: 'Sam'
			})
		).toBe('Jordan put Sam on Sound, Sun, Dec 13 (was Pat)');
		expect(changeSentence({ by: 'Jordan', job: 'Sound', was: 'Pat Hale', now: '' })).toBe(
			'Jordan took Pat off Sound'
		);
		expect(changeSentence({ by: 'Jordan', job: 'Sound', was: '', now: '' })).toBe(
			'Jordan cleared Sound'
		);
	});
	it('keeps a full name or address out of the sentence', () => {
		const s = changeSentence({
			by: 'jo@example.org',
			job: 'Camera',
			was: 'sam@example.org',
			now: 'Pat Hale'
		});
		expect(s).not.toContain('@');
		expect(s).not.toContain('Hale');
	});
	it('falls back when there is no job or day', () => {
		expect(changeSentence({ by: 'Jordan' })).toBe('Jordan made a change');
	});
	it('formats Sundays and passes other text through', () => {
		expect(sundayWords('2026-12-13')).toBe('Sun, Dec 13');
		expect(sundayWords('Dec 14')).toBe('Dec 14');
	});
});

describe('system chips', () => {
	const now = Date.parse('2026-12-03T12:00:00Z');
	const iso = (min: number) => new Date(now - min * 60_000).toISOString();
	it('says up to date with when', () => {
		const [rota, backup] = systemChips({
			sync: 'ok',
			checkedAt: iso(4),
			backup: { state: 'ok', lastOk: iso(60 * 9) },
			now
		});
		expect(rota).toMatchObject({
			word: 'Up to date',
			words: 'Last ran 4 minutes ago',
			label: 'Five-minute jobs'
		});
		expect(backup).toMatchObject({ word: 'Up to date', words: 'Last backup 9 hours ago' });
	});
	it('is amber at most, never red', () => {
		const chips = systemChips({
			sync: 'stale',
			checkedAt: iso(90),
			backup: { state: 'failed', lastOk: null },
			now
		});
		expect(chips.map((c) => c.word)).toEqual(['Late', 'Late']);
		for (const c of chips) expect(['ok', 'warn', 'neutral']).toContain(c.tone);
	});
	it('says checking when there is nothing yet', () => {
		const chips = systemChips({
			sync: 'empty',
			checkedAt: '',
			backup: { state: 'none', lastOk: null },
			now
		});
		expect(chips.map((c) => c.word)).toEqual(['Checking', 'Checking']);
	});
	it('has the grey line', () => {
		expect(LOGS_NOT_HERE).toBe('The hub never keeps phone numbers.');
	});
});
