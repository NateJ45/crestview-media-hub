import { describe, expect, it } from 'vitest';
import { syncCheck, syncWords } from './sync-words';

const NOW = Date.parse('2026-11-29T18:00:00Z');
const t = (checkedAt: string, changedAt = '2026-11-23T15:00:00Z') => ({ checkedAt, changedAt });

describe('the rota sync in words', () => {
	it('says when it was checked apart from when the Sheet changed, months capitalised', () => {
		expect(syncWords(t('2026-11-29T17:57:00Z'), NOW)).toBe(
			'Checked 3 minutes ago. Sheet last changed Nov 23.'
		);
		expect(syncWords(t('2026-11-29T17:59:30Z', '2026-11-29T14:00:00Z'), NOW)).toBe(
			'Checked just now. Sheet last changed today.'
		);
	});

	it('goes by the last good check, not the last change', () => {
		expect(syncCheck(t('2026-11-29T17:57:00Z'), NOW)).toBe('ok');
		expect(syncCheck(t('2026-11-29T17:00:00Z', '2026-11-29T17:59:00Z'), NOW)).toBe('stale');
		expect(syncWords(t('2026-11-23T18:00:00Z'), NOW)).toContain('Checked 6 days ago');
		expect(syncCheck(t(''), NOW)).toBe('unchecked');
		expect(syncCheck(t('', ''), NOW)).toBe('empty');
	});
});
