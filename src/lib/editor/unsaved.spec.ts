import { beforeEach, describe, expect, it, vi } from 'vitest';

type Move = { cancel: () => void; to: { url: URL } | null; type: string };
const nav = vi.hoisted(() => ({
	before: (() => {}) as (m: unknown) => void,
	goto: vi.fn(),
	mount: vi.fn()
}));
vi.mock('$app/navigation', () => ({
	beforeNavigate: (fn: (m: unknown) => void) => (nav.before = fn),
	goto: nav.goto
}));
vi.mock('svelte', async (original) => ({
	...(await original<typeof import('svelte')>()),
	mount: nav.mount
}));
vi.mock('./LeaveSheet.svelte', () => ({ default: {} }));

const { leaving, useUnsavedGuard } = await import('./unsaved.svelte.js');

const away = new URL('https://hub.test/admin');
/** Somebody presses a link: was the move stopped? */
function press(type = 'link'): boolean {
	const cancel = vi.fn();
	nav.before({ cancel, to: { url: away }, type } satisfies Move);
	return cancel.mock.calls.length > 0;
}

beforeEach(() => {
	leaving.open = false;
	nav.goto.mockReset();
	nav.mount.mockReset();
	vi.stubGlobal('document', { body: {} });
});

describe('leaving a screen with unsaved changes', () => {
	it('falls back to the browser question when the sheet cannot be fetched', async () => {
		nav.mount.mockImplementationOnce(() => {
			throw new Error('no connection');
		});
		const question = vi.fn(() => true);
		vi.stubGlobal('confirm', question);
		useUnsavedGuard(() => true);
		expect(press()).toBe(true);
		await vi.waitFor(() => expect(question).toHaveBeenCalledOnce());
		expect(leaving.open).toBe(false);
		expect(nav.goto).toHaveBeenCalledWith(away);
	});

	it('asks with the shared sheet when the screen has none, and then goes where they were heading', async () => {
		useUnsavedGuard(() => true);
		expect(press()).toBe(true);
		expect(leaving.open).toBe(true);
		await vi.waitFor(() => expect(nav.mount).toHaveBeenCalledOnce());
		leaving.go();
		expect(nav.goto).toHaveBeenCalledWith(away);
		// The move it makes itself is not stopped again.
		expect(press()).toBe(false);
	});

	it('leaves the asking to a screen that draws its own sheet', () => {
		const guard = useUnsavedGuard(() => true);
		expect(guard.confirmLeave).toBe(false);
		expect(press()).toBe(true);
		expect(guard.confirmLeave).toBe(true);
		expect(leaving.open).toBe(false);
	});

	it('stays out of the way with nothing to lose, and when the tab itself is closing', () => {
		let dirty = false;
		const guard = useUnsavedGuard(() => dirty);
		expect(press()).toBe(false);
		dirty = true;
		expect(press('leave')).toBe(false);
		guard.allowLeaving();
		expect(press()).toBe(false);
	});
});
