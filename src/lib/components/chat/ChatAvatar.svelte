<script lang="ts">
	// A chat person's round avatar: their team directory face (photo, emblem or chosen colour) when
	// the page has one for them, else their initial in a tint per first name (`toneOf`, never a
	// status hue). Faces come only from the layout's `chatPeople` (chat-people.ts, built from the
	// directory's own `loadDirectory` and `loadFaces`, so hidden pictures and photos an under-18 has
	// not allowed never arrive). `presence` draws a dot ONLY when given (people column, DM rows,
	// cards): online filled, idle a half tone, offline a hollow ring, always with words beside it
	// for screen readers and in a tooltip. Never a time.
	import { page } from '$app/state';
	import { toneOf } from '#lib/chat-ui.js';
	import { PRESENCE_WORDS, type Presence } from '#lib/chat.js';
	import type { Face } from '#lib/profiles.js';
	import Avatar from '../ui/Avatar.svelte';

	let {
		name,
		pid = '',
		face,
		size = 'md',
		presence = null
	}: {
		name: string;
		/** The person's opaque id: looks up their face in `chatPeople`. */
		pid?: string;
		/** A face given directly (wins over the lookup). */
		face?: Face | null;
		/** xs 24px (a group's stacked faces), sm 32px (rail, people column), md 40px (message rows), lg 96px (the card). */
		size?: 'xs' | 'sm' | 'md' | 'lg';
		presence?: Presence | null;
	} = $props();

	const PX = { xs: 24, sm: 32, md: 40, lg: 96 } as const;
	const shown = $derived.by(() => {
		if (face !== undefined) return face;
		if (!pid) return null;
		const people = (page.data as { chatPeople?: Record<string, { face: Face | null }> }).chatPeople;
		return people?.[pid]?.face ?? null;
	});
	const words = $derived(presence ? PRESENCE_WORDS[presence] : '');
</script>

<span
	class="av {size}"
	data-hue={toneOf(name)}
	aria-hidden={presence ? undefined : 'true'}
	title={words || undefined}
>
	{#if shown}
		<Avatar {name} face={shown} size={PX[size]} />
	{:else}
		<span class="ini" aria-hidden="true">{name.slice(0, 1)}</span>
	{/if}
	{#if presence}
		<span class="dot {presence}">
			<span class="visually-hidden">{words}</span>
		</span>
	{/if}
</span>

<style>
	.av {
		position: relative;
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--s-10);
		height: var(--s-10);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--hue);
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		text-transform: uppercase;
	}
	.av > :global(.av) {
		grid-area: 1 / 1;
	}
	.xs {
		width: var(--s-6);
		height: var(--s-6);
		font-size: var(--t-xs);
	}
	.sm {
		width: var(--s-8);
		height: var(--s-8);
		font-size: var(--t-sm);
	}
	.lg {
		width: calc(var(--s-12) * 2);
		height: calc(var(--s-12) * 2);
		font-size: var(--t-2xl);
	}
	.dot {
		position: absolute;
		inset-inline-end: calc(var(--s-h) * -1);
		bottom: calc(var(--s-h) * -1);
		width: var(--s-3);
		height: var(--s-3);
		border-radius: var(--r-pill);
		box-shadow: 0 0 0 var(--ring-w-2) var(--card);
	}
	.lg .dot {
		inset-inline-end: var(--s-1);
		bottom: var(--s-1);
		width: var(--s-5);
		height: var(--s-5);
	}
	.dot.online {
		background: var(--acc);
	}
	/* Idle: half the disc, so it never relies on colour alone. */
	.dot.idle {
		background: linear-gradient(90deg, var(--ink2) 50%, var(--card) 50%);
		box-shadow:
			0 0 0 var(--ring-w-2) var(--card),
			inset 0 0 0 var(--ring-w-2) var(--ink2);
	}
	.dot.offline {
		background: var(--card);
		box-shadow:
			0 0 0 var(--ring-w-2) var(--card),
			inset 0 0 0 var(--ring-w-2) var(--ink3);
	}
</style>
