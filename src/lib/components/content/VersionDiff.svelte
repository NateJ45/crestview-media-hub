<script lang="ts">
	// A line diff between a saved version and the guide as it is now. Each changed line has a
	// "+" or minus sign and is read out as "Added" or "Removed", so colour never carries the
	// meaning alone. Unchanged stretches collapse to "N unchanged lines not shown".
	type Item = { kind: 'add' | 'del' | 'same'; text: string } | { kind: 'skip'; count: number };

	let { diff, stats }: { diff: Item[]; stats: { added: number; removed: number } } = $props();

	const words = { add: 'Added', del: 'Removed', same: 'Unchanged' } as const;
</script>

<p class="key">
	<span class="k add">
		<b aria-hidden="true">+</b> Added back: in this version, not in the guide now.
	</span>
	<span class="k del">
		<b aria-hidden="true">&minus;</b> Taken out: in the guide now, not in this version.
	</span>
</p>
<p class="count">{stats.added} added, {stats.removed} taken out.</p>
<div class="diff" role="list">
	{#each diff as item, i (i)}
		{#if item.kind === 'skip'}
			<div class="dl skip" role="listitem">
				{item.count} unchanged {item.count === 1 ? 'line' : 'lines'} not shown
			</div>
		{:else}
			<div class="dl {item.kind}" role="listitem">
				<span class="mark" aria-hidden="true">
					{item.kind === 'add' ? '+' : item.kind === 'del' ? '−' : ''}
				</span>
				<span class="visually-hidden">{words[item.kind]}: </span>
				<span class="txt">{item.text || ' '}</span>
			</div>
		{/if}
	{/each}
</div>

<style>
	.key {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.k b {
		display: inline-grid;
		place-items: center;
		width: 26px;
		height: 26px;
		margin-right: var(--s-2);
		border-radius: var(--r-xs);
		font-weight: var(--w-bold);
	}
	.k.add b {
		background: var(--okbg);
		color: var(--ok);
	}
	.k.del b {
		background: var(--badbg);
		color: var(--badink);
	}
	.count {
		font-weight: var(--w-semi);
		margin-bottom: var(--s-3);
	}
	.diff {
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		overflow: hidden;
		font-size: var(--t-sm);
	}
	.dl {
		display: grid;
		grid-template-columns: 32px minmax(0, 1fr);
		padding: var(--s-1) var(--s-3) var(--s-1) 0;
		line-height: var(--lh-body);
	}
	.dl + .dl {
		border-top: 1px solid var(--ln);
	}
	.mark {
		text-align: center;
		font-weight: var(--w-bold);
	}
	.txt {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.add {
		background: var(--okbg);
		color: var(--ink);
	}
	.add .mark {
		color: var(--ok);
	}
	.del {
		background: var(--badbg);
		color: var(--ink);
	}
	.del .mark {
		color: var(--badink);
	}
	.del .txt {
		text-decoration: line-through;
		text-decoration-thickness: 1px;
	}
	.skip {
		display: block;
		padding: var(--s-1h) var(--s-3);
		background: var(--sf2);
		color: var(--ink2);
		font-style: italic;
	}
</style>
