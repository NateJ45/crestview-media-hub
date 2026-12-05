<script lang="ts">
	// The Turnstile bot check for the two forms that can cause an email: "Try a Sunday" (action
	// signup) and the sign-in email form (action signin). docs/REFERENCE.md "Bot check (Turnstile)".
	// Managed mode, drawn only when Cloudflare needs the visitor to press something
	// (appearance "interaction-only"), so almost everyone sees nothing and nothing moves. The
	// widget puts its token in a hidden `cf-turnstile-response` field inside the form.
	// Nothing at all while the site key is unset (local dev, CI): the server skips the check too.
	// `eager` renders on mount (the /try and sign-in pages); otherwise the script loads on the
	// first focus or press inside the form, so the home page and the dialog fetch nothing until
	// someone starts filling the form in.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { loadTurnstile, type TurnstileApi } from './turnstile-script.js';

	let { action, eager = false }: { action: 'signup' | 'signin'; eager?: boolean } = $props();

	const siteKey = $derived((page.data.turnstileKey as string | null | undefined) ?? null);

	let box: HTMLDivElement | undefined = $state();
	let api: TurnstileApi | null = null;
	let widgetId: string | null = null;
	let token = '';
	/** Cloudflare wants a press: the widget joins the form's flow. Otherwise it takes no room. */
	let shown = $state(false);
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
			settle(null);
			return;
		}
		widgetId =
			api.render(box, {
				sitekey: siteKey,
				action,
				appearance: 'interaction-only',
				// Flexible fills the form; a narrow phone gets the compact square instead.
				size: (box.closest('form')?.clientWidth ?? 0) < 300 ? 'compact' : 'flexible',
				theme: theme(),
				language: 'auto',
				'refresh-expired': 'auto',
				callback: (t: string) => {
					token = t;
					settle(t);
				},
				'expired-callback': () => (token = ''),
				'before-interactive-callback': () => (shown = true),
				'error-callback': () => {
					token = '';
					settle(null);
				}
			}) ?? null;
	}

	/** True when the check is on: the form should wait for `ready()` before posting. */
	export function active(): boolean {
		return !!siteKey;
	}

	/** The token, waiting for it if the widget is still working; null on failure or timeout. */
	export function ready(ms = 20000): Promise<string | null> {
		if (!siteKey) return Promise.resolve(null);
		if (token) return Promise.resolve(token);
		void start();
		return new Promise((resolve) => {
			waiters.push(resolve);
			setTimeout(() => {
				waiters = waiters.filter((w) => w !== resolve);
				resolve(null);
			}, ms);
		});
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
	<div class="ts" class:shown bind:this={box}></div>
{/if}

<style>
	/* Out of the flow (no room, no grid gap) for almost everyone; when Cloudflare asks for a
	   press the widget takes its place in the form, above the button. */
	.ts {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.ts.shown {
		position: static;
		width: auto;
		height: auto;
		max-width: 100%;
		overflow: visible;
		clip-path: none;
	}
</style>
