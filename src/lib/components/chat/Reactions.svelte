<script lang="ts">
	// The reactions under a message: one pill per emoji with its count (yours is tinted and
	// `aria-pressed`), then a trailing add chip. Names are first names, shown in a tooltip on hover
	// and focus and read out in each chip's label. Tapping a chip toggles yours.
	import { onMount } from 'svelte';
	import type { Reaction } from '#lib/chat.js';
	import { namesWords } from '#lib/chat-ui.js';
	import Icon from '../Icon.svelte';
	import Tooltip from '../ui/Tooltip.svelte';
	import EmojiGlyph from './EmojiGlyph.svelte';

	let {
		reactions,
		canReact,
		ontoggle,
		onadd
	}: {
		reactions: Reaction[];
		canReact: boolean;
		ontoggle: (emoji: string) => void;
		/** Opens the emoji picker, anchored at the chip. */
		onadd: (anchor: HTMLElement) => void;
	} = $props();

	// A count rolls to its new number and your own chip pops once, but only after the list has
	// been drawn: opening a room never animates what was already there.
	let ready = $state(false);
	onMount(() => {
		const t = setTimeout(() => (ready = true), 80); // raw-ok: ms, so the first paint is not animated
		return () => clearTimeout(t);
	});

	const nameOf = (r: Reaction) => {
		const e = /^:([a-z0-9_]{2,24}):$/.exec(r.emoji);
		return e ? `${e[1].replace(/_/g, ' ')} emoji` : r.emoji;
	};
</script>

{#if reactions.length}
	<ul class="chips" class:ready aria-label="Reactions">
		{#each reactions as r (r.emoji)}
			{@const who = namesWords(r.names, r.count)}
			<li>
				<Tooltip text={who}>
					<button
						type="button"
						class="chip"
						class:mine={r.mine}
						aria-pressed={r.mine}
						aria-label="{nameOf(r)}, {r.count}: {who}"
						disabled={!canReact}
						onclick={() => ontoggle(r.emoji)}
					>
						<EmojiGlyph value={r.emoji} />
						{#key r.count}<span class="n">{r.count}</span>{/key}
					</button>
				</Tooltip>
			</li>
		{/each}
		{#if canReact}
			<li>
				<button
					type="button"
					class="chip add"
					aria-label="Add a reaction"
					onclick={(e) => onadd(e.currentTarget)}
				>
					<Icon name="smile" size={18} />
				</button>
			</li>
		{/if}
	</ul>
{/if}

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
		min-width: var(--chip-status);
		height: calc(var(--s-6) + var(--s-1));
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--card);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			box-shadow var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-spring);
	}
	.chip:hover:not(:disabled) {
		background: var(--sf2);
		color: var(--ink);
	}
	.chip:active:not(:disabled) {
		transform: scale(0.94);
	}
	/* Yours: the accent wash and a firm accent edge, and the count in accent ink. */
	.chip.mine {
		background: var(--accbg);
		box-shadow: inset 0 0 0 var(--ring-w-1h) var(--acc);
		color: var(--acc);
	}
	.chip:disabled {
		cursor: default;
	}
	.chip:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	.add {
		color: var(--ink2);
	}
	.n {
		font-variant-numeric: tabular-nums;
	}
	.ready .n {
		animation: roll var(--dur-2) var(--ease-out);
	}
	.ready .chip.mine {
		animation: pop var(--dur-2) var(--ease-spring);
	}
	@keyframes roll {
		from {
			opacity: 0;
			transform: translateY(var(--s-1h));
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
	@keyframes pop {
		0% {
			transform: scale(0.88);
		}
		60% {
			transform: scale(1.08);
		}
		100% {
			transform: none;
		}
	}
	@media (pointer: coarse) {
		.chip {
			min-width: var(--tap);
			height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.ready .n,
		.ready .chip.mine {
			animation: none;
		}
		.chip {
			transition: none;
		}
		.chip:active:not(:disabled) {
			transform: none;
		}
	}
</style>
