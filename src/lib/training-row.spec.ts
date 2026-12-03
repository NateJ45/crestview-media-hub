import { describe, expect, it } from 'vitest';
import { trainingRow } from './training-row';

const rows = [
	{ name: 'Sam', sound: 'Trained' },
	{ name: ' sam example', sound: 'Training' },
	{ name: 'Pat', sound: '' }
];

describe('trainingRow', () => {
	it('prefers the full name, then the rota name, ignoring case and spaces', () => {
		expect(trainingRow(rows, { rota: 'Sam', full: 'Sam Example' })?.sound).toBe('Training');
		expect(trainingRow(rows, { rota: 'pat', full: 'Pat Example' })?.name).toBe('Pat');
		expect(trainingRow(rows, { rota: 'Sam' })?.sound).toBe('Trained');
	});

	it('never matches an empty name', () => {
		expect(trainingRow([{ name: '' }], { rota: '', full: '' })).toBeUndefined();
		expect(trainingRow(rows, { rota: 'Jordan', full: '' })).toBeUndefined();
	});
});
