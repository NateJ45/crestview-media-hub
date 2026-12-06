<script lang="ts">
	// The panel trainers' list (DESIGN.md "Panel trainers"): one card a panel, each a link to its own
	// trainer. A panel whose words a leader has not yet ticked off says "Being checked".
	import { Card } from '#lib/components/ui/index.js';
	import { CHECKING_SHORT } from '#lib/trainers.js';

	let {
		panels
	}: {
		panels: { id: string; name: string; line: string; controls: number; checked: boolean }[];
	} = $props();
</script>

<ul class="cards">
	{#each panels as p (p.id)}
		<li>
			<Card>
				<a class="open" href="/my/learn/panels/{p.id}">
					<span class="name">{p.name}</span>
					<span class="line">{p.line}</span>
					<span class="meta">
						{p.controls} controls{p.checked ? '' : ` · ${CHECKING_SHORT}`}
					</span>
				</a>
			</Card>
		</li>
	{/each}
</ul>

<style>
	.cards {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.open {
		display: grid;
		gap: var(--s-1);
		color: var(--ink);
		text-decoration: none;
	}
	.open:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 4px;
		border-radius: var(--r-sm);
	}
	.name {
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		color: var(--acc);
	}
	.line {
		text-wrap: pretty;
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
