<script lang="ts">
	// The Teams section of the service page's column: each team on the day, counted over every
	// service, with what is still needed in words. A row goes to that team's card in the middle: the
	// first one that is short of somebody, where there is one.
	import { neededWords, ofWords, type ServiceBlock } from '#lib/service-page.js';

	let {
		services,
		ongo
	}: {
		services: readonly ServiceBlock[];
		/** The ids of the team's card and, when that service is folded, of its heading. */
		ongo: (ids: string[]) => void;
	} = $props();

	const teams = $derived.by(() => {
		const by: Record<string, { label: string; filled: number; total: number; ids: string[] }> = {};
		for (const b of services)
			for (const c of b.cards) {
				const t = (by[c.team] ??= { label: c.label, filled: 0, total: 0, ids: [] });
				if (!t.ids.length || (t.filled === t.total && c.filled < c.total))
					t.ids = [`t-${b.id}-${c.team}`, `svc-${b.id}`];
				t.filled += c.filled;
				t.total += c.total;
			}
		return Object.entries(by).map(([key, t]) => ({ key, ...t }));
	});
</script>

<ul>
	{#each teams as t (t.key)}
		<li>
			<button type="button" onclick={() => ongo(t.ids)}>
				<span class="name">{t.label}</span>
				<span class="of">{ofWords(t.filled, t.total)}</span>
				{#if t.total > t.filled}
					<span class="need">{neededWords(t.total - t.filled)}</span>
				{/if}
			</button>
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	button {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--btn-h);
		padding: 0;
		border: 0;
		border-radius: var(--r-xs);
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		text-align: start;
		cursor: pointer;
	}
	button:hover .name {
		text-decoration: underline;
	}
	button:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.of {
		color: var(--ink2);
	}
	.need {
		margin-inline-start: auto;
		color: var(--warn);
		font-weight: var(--w-semi);
	}
</style>
