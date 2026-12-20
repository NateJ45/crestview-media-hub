<script lang="ts">
	// The row at the end of the order that is always ready (DESIGN.md "The order list"): type a name
	// and press Enter, and it is in the order with the row ready for the next. "5:00 Welcome" gives
	// it five minutes; s, m or h and a space first make a song, media or a heading, and the menu at
	// the front does the same for someone who does not know the letters.
	import { Button, Menu } from '#lib/components/ui/index.js';
	import { lengthWords } from '#lib/service-order-edit.js';
	import {
		TYPED_KINDS,
		readTyped,
		takeCode,
		type Typed,
		type TypedKind
	} from '#lib/order-typing.js';

	let {
		id,
		songs,
		moved = false,
		onadd,
		onmove,
		onhome
	}: {
		/** Unique on the page. */
		id: string;
		/** Song titles to suggest while the kind is Song. */
		songs: string[];
		/** It was moved up into the order. */
		moved?: boolean;
		onadd: (typed: Typed) => void;
		/** Alt and the arrows move the row, like any other. */
		onmove: (dir: 'up' | 'down') => void;
		/** Back to the end of the order. */
		onhome: () => void;
	} = $props();

	let text = $state('');
	let kind = $state<TypedKind>('item');
	let input = $state<HTMLInputElement>();
	const typed = $derived(readTyped(text, kind));
	const word = $derived(TYPED_KINDS.find((k) => k.key === kind)!.label);
	const hints: Record<TypedKind, string> = {
		item: 'Add an item, like 5:00 Welcome',
		song: 'Song title',
		media: 'Video, slides or picture',
		heading: 'Name of this part'
	};

	/** From the page's single keys: ready for a song, media, a heading or an item. */
	export function start(as: TypedKind) {
		kind = as;
		focus();
	}
	export function focus() {
		input?.focus();
		input?.scrollIntoView({ block: 'nearest' });
	}

	function typing() {
		const code = kind === 'item' ? takeCode(text) : null;
		if (!code) return;
		kind = code.kind;
		text = code.text;
	}
	function add() {
		if (!typed.title) return focus();
		onadd(typed);
		text = '';
		kind = 'item';
		focus();
	}
	function keys(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.isComposing) {
			e.preventDefault();
			add();
		} else if (e.key === 'Backspace' && !text && kind !== 'item') {
			e.preventDefault();
			kind = 'item';
		} else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
			e.preventDefault();
			onmove(e.key === 'ArrowUp' ? 'up' : 'down');
		}
	}
</script>

<div class="ready" data-tour="order-add">
	<Menu
		label="Kind"
		value={word}
		compact
		align="start"
		items={TYPED_KINDS.map((k) => ({
			label: k.label,
			meta: k.code,
			selected: k.key === kind,
			onselect: () => {
				kind = k.key;
				focus();
			}
		}))}
	/>
	<input
		bind:this={input}
		bind:value={text}
		{id}
		class="field"
		type="text"
		autocomplete="off"
		enterkeyhint="done"
		placeholder={hints[kind]}
		aria-label="Add to the order"
		aria-describedby="{id}-help"
		list={kind === 'song' ? `${id}-songs` : undefined}
		oninput={typing}
		onkeydown={keys}
	/>
	{#if kind === 'song'}
		<datalist id="{id}-songs">
			{#each songs as s (s)}<option value={s}></option>{/each}
		</datalist>
	{/if}
	{#if typed.length && kind !== 'heading'}<span class="len">{lengthWords(typed.length)}</span>{/if}
	<Button variant="secondary" size="sm" disabled={!typed.title} onclick={add}>Add</Button>
</div>
<p class="help" id="{id}-help">
	Start with a length, like 5:00. Type s, m or h and a space first for a song, media or a heading.
	{#if moved}
		<button type="button" onclick={onhome}>Back to the end</button>
	{/if}
</p>

<style>
	.ready {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		padding-block: var(--s-2);
	}
	.field {
		flex: 1 1 0;
		min-width: 0;
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
	}
	.field::placeholder {
		color: var(--ink2);
		opacity: 1;
	}
	.field:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: 0;
	}
	.len {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.help {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.help button {
		padding: 0;
		border: 0;
		background: none;
		color: var(--acc);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
	/* A phone: the words get the whole row, the kind and Add sit under them. */
	@container order-list (max-width: 479.98px) {
		.ready {
			flex-wrap: wrap;
			justify-content: space-between;
		}
		.field {
			order: -1;
			flex-basis: 100%;
		}
	}
	@media (pointer: coarse) {
		.field {
			min-height: var(--btn-h-lg);
		}
		.help button {
			min-height: var(--tap);
		}
	}
</style>
