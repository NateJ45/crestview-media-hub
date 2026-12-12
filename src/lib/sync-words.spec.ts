import { describe, expect, it } from 'vitest';
import { changedWords, syncCheck, syncWords } from './sync-words';

const NOW = Date.parse('2026-11-29T18:00:00Z');
const t = (checkedAt: string, changedAt = '2026-11-23T15:00:00Z') => ({ checkedAt, changedAt });

describe('the rota in words', () => {
	it('says when the rota last changed, months capitalised, and nothing about a check', () => {
		expect(syncWords(t('2026-11-29T17:57:00Z'), NOW)).toBe('Rota last changed Nov 23.');
		expect(syncWords(t('2026-11-29T17:59:30Z', '2026-11-29T14:00:00Z'), NOW)).toBe(
			'Rota last changed today.'
		);
		expect(syncWords(t('', ''), NOW)).toBe('The hub has no rota yet');
	});

	it('gives the top rail a time for the last change: minutes, then the day', () => {
		expect(changedWords('2026-11-29T17:57:00Z', NOW)).toBe('Rota changed 3 minutes ago');
		expect(changedWords('2026-11-29T14:00:00Z', NOW)).toBe('Rota changed 4 hours ago');
		expect(changedWords('2026-11-23T15:00:00Z', NOW)).toBe('Rota changed Nov 23');
		expect(changedWords('', NOW)).toBe('No rota yet');
	});

	it('goes by the last good check, not the last change', () => {
		expect(syncCheck(t('2026-11-29T17:57:00Z'), NOW)).toBe('ok');
		expect(syncCheck(t('2026-11-29T17:00:00Z', '2026-11-29T17:59:00Z'), NOW)).toBe('stale');
		expect(syncCheck(t(''), NOW)).toBe('unchecked');
		expect(syncCheck(t('', ''), NOW)).toBe('empty');
	});
});
