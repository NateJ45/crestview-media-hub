<script lang="ts">
	// The Turnstile bot check for the two forms that can cause an email: "Try a Sunday" (action
	// signup) and the sign-in email form (action signin). docs/REFERENCE.md "Bot check (Turnstile)".
	// Managed mode, drawn only when Cloudflare needs the visitor to press something
	// (appearance "interaction-only"), so almost everyone sees nothing. For the few it asks, the box
	// waits out of sight until they press the form's own button, then takes its place above it: it
	// used to arrive seconds after the page and push the button away from a thumb on its way there
	// (2027-01-02; `npm run ui:space` holds the button still). The
	// widget puts its token in a hidden `cf-turnstile-response` field inside the form.
	// Nothing at all while the site key is unset (local dev, CI): the server skips the check too.
	// `eager` renders on mount (sign-in, and the Try form's `page` layout); otherwise the script
	// loads on the first focus or press inside the form, so home, /try and the dialog fetch nothing
	// until someone starts filling the form in.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { loadTurnstile, type TurnstileApi } from './turnstile-script.js';

	let {
		action,
		eager = false,
		asking = $bindable(false),
		stuck = $bindable(false)
	}: {
		action: 'signup' | 'signin' | 'stream';
		eager?: boolean;
		/** True while Cloudflare waits for the visitor to tick the box: the form's button says so. */
		asking?: boolean;
		/** True after a wait ended with no token: the form shows CHECK_STUCK and sends nothing. */
		stuck?: boolean;
	} = $props();

	const siteKey = $derived((page.data.turnstileKey as string | null | undefined) ?? null);

	let box: HTMLDivElement | undefined = $state();
	let api: TurnstileApi | null = null;
	let widgetId: string | null = null;
	let token = '';
	/** Cloudflare wants a press. */
	let needed = $state(false);
	/** The person has pressed the form's button, so the form may make room for the box. */
	let pressed = $state(false);
	const shown = $derived(needed && pressed);
	/** Drawn as Cloudflare's plain visible box after a stuck try: the way it works everywhere. */
	let visible = false;
	let started = false;
	let gone = false;
	let waiters: ((t: string | null) => void)[] = [];

	const settle = (t: string | null) => {
		const list = waiters;
		waiters = [];
		for (const w of list) w(t);
	};

	function theme(): 'light' | 'dark' | 'auto' {
		const t = document.documentElement.dataset.theme;
		return t === 'dark' || t === 'light' ? t : 'auto';
	}

	async function start() {
		if (started || !siteKey || !box) return;
		started = true;
		api = await loadTurnstile();
		if (gone || !box) return;
		if (!api) {
			if (waiters.length) stuck = true;
			settle(null);
			return;
		}
		widgetId =
			api.render(box, {
				sitekey: siteKey,
				action,
				appearance: visible ? 'always' : 'interaction-only',
				// Flexible fills the form; a narrow phone gets the compact square instead.
				size: (box.closest('form')?.clientWidth ?? 0) < 300 ? 'compact' : 'flexible',
				theme: theme(),
				language: 'auto',
				'refresh-expired': 'auto',
				callback: (t: string) => {
					token = t;
					asking = false;
					stuck = false;
					settle(t);
				},
				'expired-callback': () => (token = ''),
				'before-interactive-callback': () => {
					needed = true;
					asking = true;
				},
				'after-interactive-callback': () => (asking = false),
				'error-callback': () => {
					token = '';
					asking = false;
					if (waiters.length) stuck = true;
					settle(null);
				}
			}) ?? null;
	}

	/** True when the check is on: the form should wait for `ready()` before posting. */
	export function active(): boolean {
		return !!siteKey;
	}

	/** The last wait ended with no token (the form sends nothing and shows CHECK_STUCK). */
	export function failed(): boolean {
		return stuck;
	}

	function showBox() {
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		box?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
	}

	/**
	 * The token, waiting for it if the widget is still working; null on failure or timeout. While
	 * Cloudflare waits for a tick the wait goes on (up to `pressMs`) and the box is brought into
	 * view: timing out under a person who has not seen the box only sends a post that is refused.
	 */
	export function ready(ms = 20000, pressMs = 300000): Promise<string | null> {
		if (!siteKey) return Promise.resolve(null);
		if (token) return Promise.resolve(token);
		stuck = false;
		pressed = true;
		void start();
		const began = Date.now();
		return new Promise((resolve) => {
			waiters.push(resolve);
			const give = () => {
				if (!waiters.includes(resolve)) return;
				if (asking && !gone && Date.now() - began < pressMs) {
					setTimeout(give, 1000);
					return;
				}
				waiters = waiters.filter((w) => w !== resolve);
				// No token and no tick asked for: the check is stuck on this device. Start it again
				// so the next press has a fresh try.
				stuck = true;
				redrawVisible();
				resolve(null);
			};
			setTimeout(give, ms);
		});
	}

	$effect(() => {
		// A send is waiting on the box: bring it into view rather than leave it below the fold.
		if (asking && shown && waiters.length) showBox();
	});

	/**
	 * The check stalled without asking for a tick (seen on Chrome for Android, where the same phone
	 * passes Cloudflare's demo): draw it again as the ordinary visible box, which then runs while
	 * the person reads the note, so their next press has a token waiting.
	 */
	function redrawVisible() {
		if (gone || !api) return;
		try {
			if (widgetId) api.remove(widgetId);
		} catch {
			// Already gone.
		}
		widgetId = null;
		token = '';
		visible = true;
		needed = true;
		started = false;
		void start();
	}

	/** Tokens are single use: call after every answer that leaves the form on screen. */
	export function reset() {
		token = '';
		if (gone || !api || !widgetId) return;
		try {
			api.reset(widgetId);
		} catch {
			// Already gone (the page moved on): nothing to reset.
		}
	}

	onMount(() => {
		if (!siteKey || !box) return;
		const form = box.closest('form');
		const go = () => void start();
		if (eager) go();
		else {
			form?.addEventListener('focusin', go, { once: true });
			form?.addEventListener('pointerdown', go, { once: true });
		}
		return () => {
			gone = true;
			form?.removeEventListener('focusin', go);
			form?.removeEventListener('pointerdown', go);
			settle(null);
			try {
				if (api && widgetId) api.remove(widgetId);
			} catch {
				// Nothing left to remove.
			}
		};
	});
</script>

{#if siteKey}
	<div class="ts" class:held={needed && !pressed} class:shown bind:this={box}></div>
{/if}

<style>
	/* Out of the flow (no room, no grid gap) for almost everyone; when Cloudflare asks for a
	   press the widget waits unseen, and takes its place in the form, above the button, once the
	   button is pressed. Never clipped or shrunk to
	   hide it (Cloudflare hides it itself): on Chrome for Android a check drawn in a clipped 1px box
	   started and never finished (2026-12-08). */
	.ts {
		position: absolute;
	}
	.ts.held {
		visibility: hidden;
	}
	.ts.shown {
		position: static;
		max-width: 100%;
	}
</style>
