<script lang="ts">
	// The keys of the hub: one listener for the page's own single keys and for `?`, and the list of
	// them (the page's first, then the ones that work everywhere) with the switch that turns single
	// keys off. The list also opens from "Tours and help" and Settings. `/` and Ctrl K are handled by
	// WikiSearch. docs/DESIGN.md "Keyboard shortcuts".
	import Sheet from './ui/Sheet.svelte';
	import SingleKeysChoice from './SingleKeysChoice.svelte';
	import { SHORTCUTS, keyContext, pageKeyFor, shortcutFor } from '#lib/shortcuts.js';
	import { pageKeys } from '#lib/page-keys.svelte.js';
	import { singleKeys } from '#lib/single-keys.svelte.js';

	function onKey(e: KeyboardEvent) {
		const ctx = keyContext(e, singleKeys.on);
		if (shortcutFor(e, ctx) === 'help') {
			e.preventDefault();
			pageKeys.listOpen = true;
			return;
		}
		const hit = pageKeyFor(e, ctx, pageKeys.all);
		if (hit && hit.run() !== false) e.preventDefault();
	}
</script>

<svelte:window onkeydown={onKey} />

{#snippet row(label: string, keys: string[][])}
	<li>
		<span class="what">{label}</span>
		<span class="keys">
			{#each keys as combo, i (i)}
				{#if i > 0}<span class="or">or</span>{/if}
				<span class="combo">
					{#each combo as cap, j (j)}<kbd>{cap}</kbd>{/each}
				</span>
			{/each}
		</span>
	</li>
{/snippet}

<Sheet bind:open={pageKeys.listOpen} title="Keyboard shortcuts">
	{#if pageKeys.all.length}
		<h3>On this page</h3>
		<ul class="list" class:off={!singleKeys.on}>
			{#each pageKeys.all as k (k.key)}{@render row(k.label, [[k.key.toUpperCase()]])}{/each}
		</ul>
		<h3>Everywhere</h3>
	{/if}
	<ul class="list">
		{#each SHORTCUTS as s (s.id)}{@render row(s.label, s.keys)}{/each}
	</ul>
	<div class="switch">
		<div>
			<p class="what">Single keys</p>
			<p class="note">
				{singleKeys.on
					? 'They never work while you are typing. Everything here also has a button.'
					: 'Off in this browser. Ctrl K and Esc still work.'}
			</p>
		</div>
		<SingleKeysChoice name="single-keys-list" />
	</div>
</Sheet>

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		min-height: var(--row-list);
		border-bottom: 1px solid var(--ln);
	}
	.keys {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		flex-shrink: 0;
	}
	.combo {
		display: inline-flex;
		gap: var(--s-1);
	}
	.or {
		font-size: var(--t-xs);
		color: var(--ink3);
	}
	kbd {
		min-width: 1.75rem;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-xs);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-align: center;
	}
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.list + h3 {
		margin-top: var(--s-4);
	}
	.off {
		color: var(--ink3);
	}
	.switch {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		margin-top: var(--s-4);
	}
	.switch > div {
		flex: 1 1 14rem;
	}
	p {
		margin: 0;
	}
	.note {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
</style>
