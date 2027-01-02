import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The enhance mock keeps the submit function, so a test can play a save through busyEnhance.
const seen = vi.hoisted(() => ({ submit: null as null | ((input: unknown) => unknown) }));
vi.mock('$app/forms', () => ({
	enhance: (_node: unknown, fn: (input: unknown) => unknown) => {
		seen.submit = fn;
		return { destroy() {} };
	},
	deserialize: JSON.parse
}));
vi.mock('$app/navigation', () => ({ invalidateAll: async () => {} }));
const { busyEnhance } = await import('./enhance.js');
const { toast } = await import('#lib/toast.svelte.js');

// Only what the helper asks of a page: what has focus, and what a control is.
const body = { tag: 'body' };
const page = { body, activeElement: body as unknown };
const control = (typed = false) => {
	const el = {
		isConnected: true,
		disabled: false,
		matches: () => typed,
		focus: vi.fn(() => {
			if (!el.disabled) page.activeElement = el;
		})
	};
	return el;
};
let coarse = false;

beforeEach(() => {
	page.activeElement = body;
	coarse = false;
	toast.lastInput = 'keyboard';
	vi.stubGlobal('document', page);
	vi.stubGlobal('matchMedia', () => ({ matches: coarse }));
});
afterEach(() => vi.unstubAllGlobals());

type Control = ReturnType<typeof control>;

/** Save a form with `on` in focus. SvelteKit's own part, `update`, puts focus on the page. */
async function save(
	on: Control,
	opts: { during?: () => void; after?: () => void; pressed?: Control; type?: string } = {}
) {
	page.activeElement = on;
	const form = {
		contains: (x: unknown) => x === on && !opts.pressed
	} as unknown as HTMLFormElement;
	busyEnhance(form, {
		// As a Button does: disabled while it saves.
		busy: (b) => (on.disabled = b),
		after: opts.after
	});
	const done = seen.submit!({ cancel() {}, submitter: opts.pressed ?? null }) as (
		r: unknown
	) => Promise<void>;
	const update = async () => {
		page.activeElement = body;
		opts.during?.();
	};
	await done({ result: { type: opts.type ?? 'success', status: 200 }, update });
	await new Promise((r) => setTimeout(r));
}

describe('a save leaves the keyboard where it was', () => {
	it('goes back to the switch or button that was pressed, without moving the page', async () => {
		const on = control();
		await save(on);
		expect(page.activeElement).toBe(on);
		expect(on.focus).toHaveBeenCalledWith({ preventScroll: true });
	});

	it('goes back to a button that stands outside its form', async () => {
		const on = control();
		await save(on, { pressed: on });
		expect(page.activeElement).toBe(on);
	});

	it('leaves a finger and a mouse alone', async () => {
		toast.lastInput = 'pointer';
		const on = control();
		await save(on);
		expect(on.focus).not.toHaveBeenCalled();
	});

	it('leaves focus where the page has put it on purpose', async () => {
		const on = control();
		const next = control();
		await save(on, { after: () => next.focus() });
		expect(page.activeElement).toBe(next);
		expect(on.focus).not.toHaveBeenCalled();
	});

	it('does nothing when the control has gone, or the save leads to another page', async () => {
		const gone = control();
		await save(gone, { during: () => (gone.isConnected = false) });
		expect(gone.focus).not.toHaveBeenCalled();
		const left = control();
		await save(left, { type: 'redirect' });
		expect(left.focus).not.toHaveBeenCalled();
	});

	it('never opens the keyboard on a phone’s screen again', async () => {
		coarse = true;
		const field = control(true);
		await save(field);
		expect(field.focus).not.toHaveBeenCalled();
		const button = control();
		await save(button);
		expect(page.activeElement).toBe(button);
	});
});
