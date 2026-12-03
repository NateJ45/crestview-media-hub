import { describe, expect, it } from 'vitest';
import {
	boardConfirmLabel,
	boardMoveEffect,
	firstName,
	signedOffWords,
	signOffEffect
} from './signoff-words.js';

describe('signOffEffect', () => {
	it('says "becomes Trained" only when an on-your-own step moves the tab there', () => {
		expect(signOffEffect({ person: 'Pat', job: 'Camera', level: 'Training', kind: 'alone' })).toBe(
			'Pat becomes Trained on Camera and will appear on cover lists and in offers for it. Only sign off what you saw. This only goes up.'
		);
		expect(signOffEffect({ person: 'Pat', job: 'Camera', level: '', kind: 'alone' })).toContain(
			'becomes Trained'
		);
	});

	it('says Learning for a shadow or beside step from Not trained', () => {
		const s = signOffEffect({ person: 'Pat', job: 'Camera', level: '', kind: 'shadow' });
		expect(s).toBe(
			'Pat becomes Learning on Camera on the Training tab. Only sign off what you saw. This only goes up.'
		);
		expect(s).not.toContain('cover lists');
	});

	it('names no change when the tab already holds the level (never lowered)', () => {
		const a = signOffEffect({ person: 'Pat', job: 'Camera', level: 'Trained', kind: 'alone' });
		expect(a).toBe(
			'Pat is already Trained on Camera, so the Training tab stays as it is. Only sign off what you saw.'
		);
		expect(a).not.toContain('becomes');
		const b = signOffEffect({ person: 'Pat', job: 'Camera', level: 'Training', kind: 'beside' });
		expect(b).toContain('already Learning');
		expect(b).not.toContain('becomes');
	});

	it('uses only the first name and never promises a change for a self step', () => {
		expect(signOffEffect({ person: 'Pat S.', job: 'Sound', level: '', kind: 'guide' })).toBe(
			'Only sign off what you saw.'
		);
		expect(
			signOffEffect({ person: 'Pat S.', job: 'Sound', level: '', kind: 'alone' }).startsWith(
				'Pat becomes'
			)
		).toBe(true);
	});
});

describe('board words', () => {
	it('words a move up to Trained and to Learning', () => {
		expect(boardMoveEffect({ person: 'Pat', job: 'Camera', to: 'trained' })).toBe(
			'Pat becomes Trained on Camera and will appear on cover lists and in offers for it. This only goes up.'
		);
		expect(boardMoveEffect({ person: 'Pat', job: 'Camera', to: 'learning' })).toBe(
			'Pat becomes Learning on Camera on the Training tab. This only goes up.'
		);
		expect(boardConfirmLabel('trained')).toBe('Yes, mark Trained');
		expect(boardConfirmLabel('learning')).toBe('Yes, mark Learning');
	});

	it('the toast and first name', () => {
		expect(signedOffWords(3, 'Pat S.')).toBe('Signed off Step 3 for Pat');
		expect(firstName('  Sam  ')).toBe('Sam');
	});
});
