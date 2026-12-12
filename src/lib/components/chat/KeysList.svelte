<script lang="ts">
	// The keys that work in chat (`KEYBINDS`), as a definition list: the keys as <kbd>, then what
	// they do. Used by Settings, Keybinds and the "?" sheet, so both always say the same.
	import { KEYBINDS } from '#lib/chat-prefs.js';
</script>

<dl class="keys">
	{#each KEYBINDS as k, i (k.does)}
		{#if k.group && k.group !== KEYBINDS[i - 1]?.group}<h3 class="group">{k.group}</h3>{/if}
		<div class="row">
			<dt>
				{#each k.keys as key, i (key)}{#if i}<span class="plus" aria-hidden="true">
							+
						</span>{/if}<kbd>{key}</kbd>{/each}
			</dt>
			<dd>{k.does}</dd>
		</div>
	{/each}
</dl>

<style>
	.keys {
		display: grid;
		margin: 0;
	}
	.group {
		margin: var(--s-4) 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
	}
	.group:first-child {
		margin-top: 0;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		min-height: var(--input-h);
		padding: var(--s-2) 0;
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline between rows */
	}
	.row:last-child {
		border-bottom: 0;
	}
	dt {
		order: 2;
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-1);
	}
	dd {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-base);
	}
	kbd {
		min-width: var(--s-6);
		padding: var(--s-h) var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--card);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		text-align: center;
	}
	.plus {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
</style>
