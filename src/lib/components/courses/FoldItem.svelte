<script lang="ts">
	// One numbered item in the course editor's lists (a lesson, a check question, an exam
	// question): a row that says what it is at a glance and folds its form away. The row is a
	// button (the number, the words, one quiet line of facts, any marks); beside it sit the
	// order buttons and Remove as icon buttons, so the order never needs a drag (WCAG 2.5.7).
	// The form opens under the row with `transition:expand`; nothing in it is lost while it is
	// shut, because the editor keeps the values in state, not in the fields.
	import type { Snippet } from 'svelte';
	import { expand } from '#lib/motion.js';
	import Icon from '#lib/components/Icon.svelte';
	import { IconButton } from '#lib/components/ui/index.js';

	let {
		n,
		title,
		empty = 'Not written yet',
		meta = '',
		noun,
		open = $bindable(false),
		first = false,
		last = false,
		onup,
		ondown,
		onremove,
		marks,
		children
	}: {
		/** Its place in the list, from 1. */
		n: number;
		/** The item's own words (a question, a lesson's guide title). */
		title: string;
		/** Shown, muted, while `title` is empty. */
		empty?: string;
		/** One quiet line of facts under the words ("Pick one · 3 choices"). */
		meta?: string;
		/** What it is, for the buttons' names ("lesson", "check question"). */
		noun: string;
		open?: boolean;
		first?: boolean;
		last?: boolean;
		onup: () => void;
		ondown: () => void;
		onremove: () => void;
		/** Status marks at the end of the row ("Being checked"). */
		marks?: Snippet;
		children: Snippet;
	} = $props();

	const uid = $props.id();
	const words = $derived(title.trim());
</script>

<div class="fold" class:open>
	<div class="head">
		<button
			type="button"
			class="row"
			aria-expanded={open}
			aria-controls="fold-{uid}"
			onclick={() => (open = !open)}
		>
			<span class="n" aria-hidden="true">{n}</span>
			<span class="words">
				<span class="visually-hidden">{noun} {n}: </span>
				<span class="t" class:none={!words}>{words || empty}</span>
				{#if meta}<span class="m">{meta}</span>{/if}
			</span>
			{#if marks}<span class="marks">{@render marks()}</span>{/if}
			<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
		</button>
		<div class="tools">
			<IconButton icon="arrow-up" label="Move {noun} {n} up" disabled={first} onclick={onup} />
			<IconButton icon="arrow-down" label="Move {noun} {n} down" disabled={last} onclick={ondown} />
			<IconButton icon="close" label="Remove {noun} {n}" onclick={onremove} />
		</div>
	</div>
	{#if open}
		<div class="body" id="fold-{uid}" transition:expand>
			{@render children()}
		</div>
	{/if}
</div>

<style>
	.fold {
		min-width: 0;
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		transition: border-color var(--dur-1) var(--ease-out);
	}
	.fold.open {
		border-color: var(--ln2);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		padding-inline-end: var(--s-2);
	}
	.row {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
		border: 0;
		border-radius: var(--r-lg);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.row:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(var(--s-h) * -1);
	}
	.n {
		flex: none;
		display: grid;
		place-items: center;
		inline-size: var(--s-8);
		block-size: var(--s-8);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.words {
		flex: 1 1 auto;
		min-width: 0;
		display: grid;
	}
	.t {
		font-weight: var(--w-semi);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.fold.open > .head .t {
		white-space: normal;
	}
	.t.none {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
	.m {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.marks {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	.chev {
		flex: none;
		display: inline-flex;
		color: var(--ink3);
		transform: rotate(90deg);
		transition: transform var(--dur-1) var(--ease-out);
	}
	.fold.open > .head .chev {
		transform: rotate(-90deg);
	}
	.tools {
		flex: none;
		display: flex;
		align-items: center;
	}
	.body {
		padding: var(--s-2) var(--s-4) var(--s-4);
		border-top: var(--ring-w-1) solid var(--ln);
	}
	@media (max-width: 639.98px) {
		/* The order buttons drop under the words, so the question keeps the row's width. */
		.head {
			flex-wrap: wrap;
			padding-inline-end: 0;
		}
		.row {
			flex-basis: 100%;
			flex-wrap: wrap;
			align-items: flex-start;
			min-height: 0;
			padding: var(--s-3) var(--s-3) 0;
		}
		.words {
			flex-basis: 0;
		}
		/* A question is a sentence: two lines of it, not half of one. */
		.t {
			white-space: normal;
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
		.fold.open > .head .t {
			display: block;
		}
		.chev {
			padding-top: var(--s-1);
		}
		.marks {
			order: 3;
			flex-basis: 100%;
			justify-content: flex-start;
			padding-inline-start: calc(var(--s-8) + var(--s-3));
		}
		.tools {
			margin-inline-start: auto;
			padding: 0 var(--s-1);
			margin-top: calc(var(--s-1) * -1);
		}
		.body {
			padding-inline: var(--s-3);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.fold {
			transition: none;
		}
	}
</style>
