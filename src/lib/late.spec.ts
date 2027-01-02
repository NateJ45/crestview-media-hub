import { afterEach, describe, expect, it, vi } from 'vitest';
import { Late } from './late.svelte.js';

const tick = () => new Promise((r) => setTimeout(r));
afterEach(() => vi.unstubAllGlobals());

describe('code that comes late', () => {
	it('is asked for once, however many things open it', async () => {
		const load = vi.fn(async () => 'panel');
		const late = new Late(load);
		expect(late.code).toBeNull();
		late.now();
		expect(late.code).toBeInstanceOf(Promise);
		late.now();
		await tick();
		expect(late.code).toBe('panel');
		late.now();
		expect(load).toHaveBeenCalledTimes(1);
	});
	it('waits for an idle moment, and a press before that does not', async () => {
		let idle = () => {};
		vi.stubGlobal('requestIdleCallback', (run: () => void) => (idle = run));
		const load = vi.fn(async () => 'panel');
		const late = new Late(load);
		late.soon();
		expect(load).not.toHaveBeenCalled();
		late.now();
		idle();
		expect(load).toHaveBeenCalledTimes(1);
	});
	it('asks again after a failure, then loads the page again', async () => {
		const reload = vi.fn();
		vi.stubGlobal('location', { reload });
		const load = vi.fn(async (): Promise<string> => {
			throw new Error('offline');
		});
		const late = new Late(load);
		late.now();
		await tick();
		late.again();
		await tick();
		expect(load).toHaveBeenCalledTimes(2);
		expect(reload).not.toHaveBeenCalled();
		late.again();
		expect(load).toHaveBeenCalledTimes(2);
		expect(reload).toHaveBeenCalledTimes(1);
	});
});
