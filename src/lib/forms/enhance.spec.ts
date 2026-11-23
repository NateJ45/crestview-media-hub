import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/forms', () => ({ enhance: () => ({ destroy() {} }) }));
const { NETWORK_WORDS, toastFor } = await import('./enhance.js');

describe('toastFor', () => {
	it('uses the action words on success, or the fallback, or nothing', () => {
		const ok = { type: 'success', status: 200, location: '/' } as const;
		expect(toastFor({ ...ok, data: { message: 'Saved.' } })).toEqual({
			message: 'Saved.',
			tone: 'ok'
		});
		expect(toastFor(ok, 'Done.')).toEqual({ message: 'Done.', tone: 'ok' });
		expect(toastFor(ok)).toBeNull();
	});

	it('turns a refusal message or problem into an error, and ignores non-words', () => {
		const no = { type: 'failure', status: 400, location: '/' } as const;
		expect(toastFor({ ...no, data: { message: 'Too long.' } })?.tone).toBe('error');
		expect(toastFor({ ...no, data: { problem: 'Not allowed.' } })?.message).toBe('Not allowed.');
		expect(toastFor({ ...no, data: { problem: { field: 'x' } } })).toBeNull();
	});

	it('says redirects only when given words, and network errors in plain words', () => {
		expect(toastFor({ type: 'redirect', status: 303, location: '/x' })).toBeNull();
		expect(toastFor({ type: 'redirect', status: 303, location: '/x' }, 'Sent.')?.message).toBe(
			'Sent.'
		);
		expect(toastFor({ type: 'error', error: { message: '', status: 500 } })?.message).toBe(
			NETWORK_WORDS
		);
	});
});
