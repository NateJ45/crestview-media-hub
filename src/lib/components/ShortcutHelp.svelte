<script lang="ts">
	// The "?" help sheet: lists every shortcut from the registry (src/lib/shortcuts.ts). It
	// opens on `?` when nobody is typing; the search shortcuts are handled by WikiSearch.
	import Sheet from './ui/Sheet.svelte';
	import { SHORTCUTS, isTypingTarget, shortcutFor } from '#lib/shortcuts.js';

	let open = $state(false);

	function onKey(e: KeyboardEvent) {
		const target = e.target as HTMLElement | null;
		const id = shortcutFor(e, {
			typing: isTypingTarget(e.target),
			inDialog: Boolean(target?.closest?.('dialog[open]'))
		});
		if (id === 'help') {
			e.preventDefault();
			open = true;
		}
	}
</script>

<svelte:window onkeydown={onKey} />

<Sheet bind:open title="Keyboard shortcuts">
	<ul class="list">
		{#each SHORTCUTS as s (s.id)}
			<li>
				<span class="what">{s.label}</span>
				<span class="keys">
					{#each s.keys as combo, i (i)}
						{#if i > 0}<span class="or">or</span>{/if}
						<span class="combo">
							{#each combo as cap, j (j)}<kbd>{cap}</kbd>{/each}
						</span>
					{/each}
				</span>
			</li>
		{/each}
	</ul>
	<p class="note">Every one of these also has a button on the page.</p>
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
	.note {
		margin-top: var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink3);
	}
</style>
