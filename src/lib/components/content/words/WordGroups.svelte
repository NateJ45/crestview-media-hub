<script lang="ts">
	// The rows of Website and words as cards, one per group (DESIGN.md "Lists and tables"): each row is
	// one link to its editor with its state chip and who changed it last. In Everything a row shows
	// only that last edit (the line of a long list); while searching, and in a view of its own
	// (`detail`: the public pages' jobs, the social lists, the brand kit), it also says what it is and
	// where people see it, as the old pages did. A row this page added carries its old page's own
	// state words; a registry row takes the editors' state word.
	import { Card, ListRow, StatusChip } from '#lib/components/ui/index.js';
	import { CHIP, type ListGroup } from '#lib/content-list.js';
	import { fmtAgo } from '#lib/admin-format.js';
	import type { ShownRow } from '#lib/website-words.js';
	import ContentMap from '../ContentMap.svelte';

	let {
		groups,
		searching = false,
		detail = false,
		sems = {}
	}: {
		groups: ListGroup<ShownRow>[];
		searching?: boolean;
		detail?: boolean;
		/** A group key's colour family (`semantics.ts`). */
		sems?: Record<string, string>;
	} = $props();

	// Non-breaking spaces: the fact moves to the next line whole, never "Edited / by Pat".
	const last = (by: string | null, at: string | null) =>
		by && at
			? `Edited by ${by}, ${fmtAgo(at).replace(/^(Just|An|Yesterday)/, (w) => w.toLowerCase())}`.replace(
					/ /g,
					'\u00a0'
				)
			: '';
	const where = (w?: string) =>
		w ? `Where: ${w.charAt(0).toLowerCase()}${w.slice(1)}`.replace(/\.$/, '') : '';
	const facts = (r: ShownRow) =>
		detail
			? [r.hint.replace(/\.$/, ''), where(r.where), r.planned, last(r.by, r.at)]
			: searching
				? [r.hint, r.planned, last(r.by, r.at)]
				: [r.planned, last(r.by, r.at)];
</script>

<ContentMap>
	{#each groups as g (g.key)}
		<Card title={g.label} titleId="g-{g.key}" sem={sems[g.key]} pad="flush">
			<ul class="ui-list" aria-labelledby="g-{g.key}">
				{#each g.rows as r (r.id)}
					<ListRow title={r.name} href={r.href} facts={facts(r)} metaLines={detail ? 2 : 1}>
						{#snippet trailing()}
							{#if r.chip}
								<StatusChip state={r.chip.state} label={r.chip.label} />
							{:else if r.rowState}
								<StatusChip state={CHIP[r.rowState]} />
							{/if}
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{/each}
</ContentMap>
