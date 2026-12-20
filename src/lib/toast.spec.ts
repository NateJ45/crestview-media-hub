import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	TOAST_DURATION,
	TOAST_KEYBOARD_DURATION,
	TOAST_UNDO_DURATION,
	TOAST_MAX,
	Toasts,
	UNDO_FAILED,
	isUndoShortcut
} from './toast.svelte.js';

describe('toast store', () => {
	let t: Toasts;
	beforeEach(() => {
		vi.useFakeTimers();
		t = new Toasts();
	});
	afterEach(() => {
		t.clear();
		vi.useRealTimers();
	});

	it('shows a toast with defaults and removes it after 5 s', () => {
		t.show({ message: 'Saved' });
		expect(t.items).toHaveLength(1);
		expect(t.items[0]).toMatchObject({ message: 'Saved', tone: 'info', undoLabel: 'Undo' });
		vi.advanceTimersByTime(TOAST_DURATION - 1);
		expect(t.items).toHaveLength(1);
		vi.advanceTimersByTime(1);
		expect(t.items).toHaveLength(0);
	});

	it('keeps at most three, dropping the oldest', () => {
		for (const m of ['a', 'b', 'c', 'd']) t.show({ message: m });
		expect(t.items.map((i) => i.message)).toEqual(['b', 'c', 'd']);
		expect(TOAST_MAX).toBe(3);
	});

	it('says the same words once, with the clock started again, but keeps every Undo', () => {
		t.show({ message: 'Not saved', tone: 'error' });
		vi.advanceTimersByTime(TOAST_DURATION - 1);
		t.show({ message: 'Not saved', tone: 'error' });
		expect(t.items).toHaveLength(1);
		vi.advanceTimersByTime(TOAST_DURATION - 1);
		expect(t.items).toHaveLength(1);
		t.clear();
		const undo = async () => {};
		t.show({ message: 'Taken', undo });
		t.show({ message: 'Taken', undo });
		expect(t.items).toHaveLength(2);
	});

	it('dismiss closes one toast and duration 0 never times out', () => {
		const a = t.show({ message: 'a', duration: 0 });
		const b = t.show({ message: 'b' });
		t.dismiss(b);
		vi.advanceTimersByTime(60_000);
		expect(t.items.map((i) => i.id)).toEqual([a]);
	});

	it('pause stops the clock and resume carries on with the time left', () => {
		const id = t.show({ message: 'x' });
		vi.advanceTimersByTime(3000);
		t.pause(id);
		vi.advanceTimersByTime(10_000);
		expect(t.items).toHaveLength(1);
		t.resume(id);
		vi.advanceTimersByTime(1999);
		expect(t.items).toHaveLength(1);
		vi.advanceTimersByTime(1);
		expect(t.items).toHaveLength(0);
	});

	it('undo runs the callback once and closes the toast', async () => {
		const undo = vi.fn(async () => {});
		const id = t.show({ message: 'Moved', undo });
		const p = t.undo(id);
		expect(t.items[0].busy).toBe(true);
		void t.undo(id); // a double tap does nothing more
		await p;
		expect(undo).toHaveBeenCalledTimes(1);
		expect(t.items).toHaveLength(0);
	});

	it('a failed undo becomes an error toast with its words', async () => {
		const id = t.show({
			message: 'Moved',
			undo: () => {
				throw new Error('Not allowed now.');
			}
		});
		await t.undo(id);
		expect(t.items).toHaveLength(1);
		expect(t.items[0]).toMatchObject({ tone: 'error', message: 'Not allowed now.' });
		const id2 = t.show({ message: 'Again', undo: () => Promise.reject(new Error('')) });
		await t.undo(id2);
		expect(t.items.at(-1)?.message).toBe(UNDO_FAILED);
	});

	it('an undo toast stays 8 s on any input; from the keyboard it is marked; a plain one is 5 s', () => {
		t.lastInput = 'keyboard';
		t.show({ message: 'Saved' });
		t.show({ message: 'Confirmed', undo: () => {} });
		expect(t.items.map((i) => [i.keyboard, i.duration])).toEqual([
			[false, TOAST_DURATION],
			[true, TOAST_KEYBOARD_DURATION]
		]);
		vi.advanceTimersByTime(TOAST_KEYBOARD_DURATION - 1);
		expect(t.items.map((i) => i.message)).toEqual(['Confirmed']);
		t.lastInput = 'pointer';
		t.show({ message: 'Tapped', undo: () => {} });
		expect(t.items.at(-1)).toMatchObject({ keyboard: false, duration: TOAST_UNDO_DURATION });
	});

	it('undoNewest runs the newest undo, and says false with none showing', async () => {
		const a = vi.fn();
		const b = vi.fn();
		expect(t.undoNewest()).toBe(false);
		t.show({ message: 'a', undo: a });
		t.show({ message: 'b', undo: b });
		t.show({ message: 'plain' });
		expect(t.undoNewest()).toBe(true);
		await vi.runAllTimersAsync();
		expect(b).toHaveBeenCalledTimes(1);
		expect(a).not.toHaveBeenCalled();
	});

	it('Ctrl+Z or Cmd+Z counts outside text fields only', () => {
		const k = (over: Partial<KeyboardEvent> = {}) => ({
			key: 'z',
			ctrlKey: true,
			metaKey: false,
			shiftKey: false,
			altKey: false,
			...over
		});
		expect(isUndoShortcut(k(), { tagName: 'BUTTON' })).toBe(true);
		expect(isUndoShortcut(k({ ctrlKey: false, metaKey: true }), null)).toBe(true);
		expect(isUndoShortcut(k({ shiftKey: true }), null)).toBe(false);
		expect(isUndoShortcut(k({ ctrlKey: false }), null)).toBe(false);
		expect(isUndoShortcut(k(), { tagName: 'INPUT', type: 'text' })).toBe(false);
		expect(isUndoShortcut(k(), { tagName: 'INPUT', type: 'radio' })).toBe(true);
		expect(isUndoShortcut(k(), { tagName: 'TEXTAREA' })).toBe(false);
		expect(isUndoShortcut(k(), { tagName: 'DIV', isContentEditable: true })).toBe(false);
	});
});
