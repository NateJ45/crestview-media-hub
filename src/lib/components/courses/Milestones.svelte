<script lang="ts">
	// Milestones you keep: earned ones as filled medals with the date, then the next few to aim
	// for as outlines. Plain labelled tiles; no points, no ranks.
	import Icon from '#lib/components/Icon.svelte';
	import { Card } from '#lib/components/ui/index.js';
	import type { Milestone } from '#lib/learning-rhythm.js';

	let { items, show = 3 }: { items: Milestone[]; show?: number } = $props();
	const earned = $derived(items.filter((m) => m.earned));
	const next = $derived(items.filter((m) => !m.earned).slice(0, show));
	const date = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
</script>

<Card title="Milestones" level={2} figure={`${earned.length} of ${items.length}`}>
	<ul class="tiles" role="list">
		{#each earned as m (m.id)}
			<li class="tile won">
				<span class="medal" aria-hidden="true"><Icon name="medal" size={22} /></span>
				<span class="text">
					<span class="label">{m.label}</span>
					<span class="detail">{m.detail}{m.at ? `, ${date(m.at)}` : ''}</span>
				</span>
				<span class="visually-hidden">Earned</span>
			</li>
		{/each}
		{#each next as m (m.id)}
			<li class="tile">
				<span class="medal" aria-hidden="true"><Icon name="medal" size={22} stroke={1.5} /></span>
				<span class="text">
					<span class="label">{m.label}</span>
					<span class="detail">Next to aim for: {m.detail}</span>
				</span>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.tiles {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-2);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
	}
	.tile {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 56px;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		border: 1px dashed var(--ln);
		color: var(--ink2);
	}
	.won {
		border-style: solid;
		border-color: var(--ok);
		background: var(--okbg);
		color: var(--ink);
	}
	.medal {
		flex: none;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: var(--sf2);
		color: var(--ink2);
	}
	.won .medal {
		background: var(--ok);
		color: var(--sf);
	}
	.text {
		display: grid;
		min-width: 0;
	}
	.label {
		font-weight: var(--w-semi);
	}
	.detail {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
</style>
