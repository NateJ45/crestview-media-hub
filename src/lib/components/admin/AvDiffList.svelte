<script lang="ts">
	// The Schedule check's list (step A3, docs/REFERENCE.md "AV rota in the hub"): each place the
	// rota Sheet and the hub's AV tables disagree, one card per area. Read only: no buttons, no
	// menu items that change anything. Calm words, never red. Rota names only.
	import { Card } from '#lib/components/ui/index.js';
	import { AV_AREA_WORDS, type AvAreaKey } from '#lib/av-check-words.js';

	interface Diff {
		area: AvAreaKey;
		date: string;
		row: string;
		field: string;
		sheet: string;
		hub: string;
	}
	let { diffs, day }: { diffs: Diff[]; day: (iso: string) => string } = $props();

	/** Long lists stop here; the count still says how many. */
	const MAX = 200;
	const areas = $derived(
		(Object.keys(AV_AREA_WORDS) as AvAreaKey[])
			.map((a) => ({ area: a, rows: diffs.filter((d) => d.area === a) }))
			.filter((g) => g.rows.length > 0)
	);
	const shown = (v: string) => (v === '' ? 'blank' : v);
</script>

{#each areas as g (g.area)}
	<Card class="s-12" sem="av-diffs" title={AV_AREA_WORDS[g.area]} figure={String(g.rows.length)}>
		<ul class="diffs">
			<li class="head" aria-hidden="true">
				<span>Where</span><span>What</span><span>Sheet</span><span>Hub</span>
			</li>
			{#each g.rows.slice(0, MAX) as d, i (i)}
				<li>
					<span class="where">{d.date ? day(d.date) : d.row}</span>
					<span>{d.field}</span>
					<span><span class="lab">{'Sheet: '}</span>{shown(d.sheet)}</span>
					<span><span class="lab">{'Hub: '}</span>{shown(d.hub)}</span>
				</li>
			{/each}
		</ul>
		{#if g.rows.length > MAX}
			<p class="more">And {g.rows.length - MAX} more.</p>
		{/if}
	</Card>
{/each}

<style>
	.diffs {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.diffs li {
		display: grid;
		grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--s-3);
		align-items: baseline;
		padding: var(--s-2) 0;
		border-top: 1px solid var(--line);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.diffs li.head {
		border-top: 0;
		padding-top: 0;
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.where {
		font-weight: var(--w-semi);
	}
	.lab {
		display: none;
		color: var(--ink2);
	}
	.more {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
	}
	@media (max-width: 639.98px) {
		.diffs li {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: var(--s-1) var(--s-3);
		}
		.diffs li.head {
			display: none;
		}
		.lab {
			display: inline;
		}
	}
</style>
