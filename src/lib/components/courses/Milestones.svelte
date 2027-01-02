<script lang="ts">
	// Milestones you keep: the newest earned ones as filled medals with the date (the rest one press
	// away, since every course you finish adds one), then the next few to aim for as outlines. Quiet
	// rows; no points, no ranks.
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Card } from '#lib/components/ui/index.js';
	import { churchDay } from '#lib/church-clock.js';
	import type { Milestone } from '#lib/learning-rhythm.js';
	import { shortDate } from '#lib/team.js';

	let { items, show = 3 }: { items: Milestone[]; show?: number } = $props();
	const LATEST = 3;
	let all = $state(false);
	const earned = $derived(
		items.filter((m) => m.earned).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
	);
	const shown = $derived(all ? earned : earned.slice(0, LATEST));
	const next = $derived(items.filter((m) => !m.earned).slice(0, show));
	// The church's own day, so a lesson finished in the evening is never dated tomorrow.
	const date = (iso: string) => shortDate(churchDay(iso));
</script>

{#snippet more()}
	<Button
		variant="quiet"
		size="sm"
		aria-expanded={all}
		aria-label="{all ? 'Show fewer' : `See all ${earned.length}`} milestones"
		onclick={() => (all = !all)}
	>
		{all ? 'Show fewer' : `See all ${earned.length}`}
	</Button>
{/snippet}

<Card
	title="Milestones"
	level={2}
	figure={`${earned.length} of ${items.length}`}
	action={earned.length > LATEST ? more : undefined}
>
	<ul class="tiles" role="list">
		{#each shown as m (m.id)}
			<li class="tile won">
				<span class="medal" aria-hidden="true"><Icon name="medal" size={18} /></span>
				<span class="text">
					<span class="label">{m.label}</span>
					<span class="detail">{m.detail}{m.at ? `, ${date(m.at)}` : ''}</span>
				</span>
				<span class="visually-hidden">Earned</span>
			</li>
		{/each}
		{#each next as m (m.id)}
			<li class="tile">
				<span class="medal" aria-hidden="true"><Icon name="medal" size={18} stroke={1.5} /></span>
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
		gap: var(--s-3) var(--gutter);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
	}
	.tile {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		color: var(--ink2);
	}
	.won {
		color: var(--ink);
	}
	.medal {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: 50%;
		border: 1px dashed var(--ln2);
		color: var(--ink2);
	}
	.won .medal {
		border-color: var(--ok);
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
