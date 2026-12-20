<script lang="ts" generics="T">
	// A part of a page that arrives after the rest (DESIGN.md "Waiting"), in place of a bare
	// `{#await}`. Four things `{#await}` does not do: the outline is in the server's own page; a read
	// that failed, or is still out after `limit`, says so with "Try again"; a late answer is still
	// shown; and a reload after a save keeps the part as it is until the new one lands, so it never
	// flashes back to its outline.
	// `value` is what the load returned. `streamed()` never rejects, so a failed read comes back as
	// the load's own empty value: `failed` says which that is (default: null or undefined).
	import { untrack, type Snippet } from 'svelte';
	import LoadProblem from './LoadProblem.svelte';
	import Skeleton from './Skeleton.svelte';
	import { reloadPage } from '#lib/reload.js';
	import { PART_LIMIT_MS } from '#lib/time-limit.js';

	let {
		value,
		failed = (v: T) => v === null || v === undefined,
		words = 'This did not load.',
		retry = () => reloadPage(),
		limit = PART_LIMIT_MS,
		label = 'Loading',
		lines = 4,
		outline,
		problem,
		children
	}: {
		value: Promise<T> | T;
		failed?: (v: T) => boolean;
		/** What happened, in one sentence. */
		words?: string;
		/** Ask again: give `value` a new promise (default: the page's data again). */
		retry?: () => unknown;
		limit?: number;
		label?: string;
		/** Rows of the default outline. */
		lines?: number;
		/** The part's own shape while it is on its way, at the height it will have. */
		outline?: Snippet;
		/** Wraps the problem (a card's own padding and heading). */
		problem?: Snippet<[Snippet]>;
		children: Snippet<[NonNullable<T>]>;
	} = $props();

	const isPromise = (v: unknown): v is Promise<T> =>
		!!v && typeof (v as { then?: unknown }).then === 'function';

	let got = $state.raw<{ v: T } | null>(
		untrack(() => (isPromise(value) || failed(value) ? null : { v: value }))
	);
	let bad = $state(untrack(() => !isPromise(value) && failed(value)));
	let trying = $state(false);

	$effect(() => {
		const asked = value;
		let live = true;
		const settle = (v: T | undefined, ok: boolean) => {
			if (!live) return;
			clearTimeout(t);
			trying = false;
			bad = !ok;
			// A part already on screen stays through a reload that failed: old beats nothing.
			if (ok) got = { v: v as T };
		};
		const t = setTimeout(() => {
			trying = false;
			bad = true;
		}, limit);
		if (isPromise(asked))
			asked.then(
				(v) => settle(v, !untrack(() => failed(v))),
				() => settle(undefined, false)
			);
		else settle(asked, !untrack(() => failed(asked)));
		return () => {
			live = false;
			clearTimeout(t);
		};
	});

	async function again() {
		if (trying) return;
		trying = true;
		const before = value;
		try {
			await retry();
		} catch {
			trying = false;
		}
		// Nothing new was asked for: the button comes back.
		if (value === before) trying = false;
	}
</script>

{#snippet said()}<LoadProblem {words} retry={again} busy={trying} />{/snippet}

{#if got}
	{@render children(got.v as NonNullable<T>)}
{:else if bad || trying}
	{#if problem}{@render problem(said)}{:else}{@render said()}{/if}
{:else if outline}
	{@render outline()}
{:else}
	<Skeleton variant="rows" {lines} delay={0} {label} />
{/if}
