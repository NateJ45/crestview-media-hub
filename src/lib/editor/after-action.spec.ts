import { describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '$app/forms';
import { afterAction, savedLine } from './after-action.js';

const res = (r: object) => r as unknown as ActionResult;

function setup(result: object, opts: { toastText?: string } = {}) {
	const order: string[] = [];
	const show = vi.fn(() => void order.push('toast'));
	const update = vi.fn(async () => void order.push('update'));
	const refresh = vi.fn(async () => void order.push('refresh'));
	const onSuccess = vi.fn(() => void order.push('onSuccess'));
	const run = () =>
		afterAction({ result: res(result), update, refresh, onSuccess, toaster: { show }, ...opts });
	return { order, show, update, refresh, onSuccess, run };
}

describe('afterAction', () => {
	it('reloads, resets, applies the result, then toasts the action words', async () => {
		const s = setup({ type: 'success', status: 200, data: { message: 'Saved.', updatedAt: 't' } });
		expect(await s.run()).toBe(true);
		expect(s.order).toEqual(['refresh', 'onSuccess', 'update', 'toast']);
		expect(s.onSuccess).toHaveBeenCalledWith({ message: 'Saved.', updatedAt: 't' });
		expect(s.update).toHaveBeenCalledWith({ reset: false, invalidateAll: false });
		expect(s.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'ok' });
	});

	it('toastText wins over the action message', async () => {
		const s = setup(
			{ type: 'success', status: 200, data: { message: 'Saved.' } },
			{ toastText: 'Done' }
		);
		await s.run();
		expect(s.show).toHaveBeenCalledWith({ message: 'Done', tone: 'ok' });
	});

	it('a success with no words toasts nothing', async () => {
		const s = setup({ type: 'success', status: 200, data: {} });
		await s.run();
		expect(s.show).not.toHaveBeenCalled();
	});

	it('a refusal keeps the inline notice: no reload, no toast', async () => {
		const s = setup({ type: 'failure', status: 400, data: { message: 'Write something.' } });
		expect(await s.run()).toBe(false);
		expect(s.refresh).not.toHaveBeenCalled();
		expect(s.onSuccess).not.toHaveBeenCalled();
		expect(s.show).not.toHaveBeenCalled();
		expect(s.update).toHaveBeenCalledWith({ reset: false });
	});

	it('a lost connection toasts an error', async () => {
		const s = setup({ type: 'error', status: 0, error: new Error('') });
		expect(await s.run()).toBe(false);
		expect(s.show).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
	});
});

describe('savedLine', () => {
	it('words the ago phrase and the person', () => {
		expect(savedLine('5 minutes ago', 'Sam')).toBe('Saved 5 minutes ago by Sam');
		expect(savedLine('Just now', 'Sam')).toBe('Saved just now by Sam');
		expect(savedLine('Nov 21, 2:05 PM', '')).toBe('Saved on Nov 21, 2:05 PM');
		expect(savedLine('', 'Sam')).toBe('');
	});
});
