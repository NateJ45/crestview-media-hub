<script lang="ts">
	// The page that lists several editable lists (training links, social lists): each row is
	// one link to its editor, the whole row, like All content (never a row plus an Edit
	// button). One chip says where it stands; the muted line says what it is and where it
	// shows. "Built-in" is said by the chip, once, never as a sentence in every row. With more
	// than one group the cards flow into columns (`ContentMap`). DESIGN.md "List index pages".
	import { Card, ListRow, StatusChip, StatusKey } from '#lib/components/ui/index.js';
	import { CONTENT_KEY } from '#lib/status-keys.js';
	import ContentMap from './ContentMap.svelte';

	export type IndexRow = {
		key: string;
		title: string;
		href: string;
		/** What the list is, in a sentence. */
		hint: string;
		/** Where people see it ("The Playbook page of the social desk"). */
		where?: string;
		/** Who changed it last and when, in words ("Pat, 5 minutes ago"); empty when nobody has. */
		edited?: string;
		live: boolean;
		unpublished?: boolean;
	};
	export type IndexGroup = { key: string; label: string; sem?: string; rows: IndexRow[] };

	let { groups }: { groups: IndexGroup[] } = $props();

	const chip = (r: IndexRow) =>
		r.unpublished
			? ({ state: 'state-unpublished', label: 'Changes not live' } as const)
			: r.live
				? ({ state: 'state-live', label: 'Live' } as const)
				: ({ state: 'state-built-in', label: 'Built-in' } as const);
	// Non-breaking spaces: the fact wraps whole, never "Edited / by Pat".
	const editedBy = (r: IndexRow) => (r.edited ? `Edited by ${r.edited}`.replace(/ /g, ' ') : '');
	const shown = (w?: string) => (w ? `Where: ${w.charAt(0).toLowerCase()}${w.slice(1)}` : '');
</script>

{#snippet card(g: IndexGroup)}
	<Card title={g.label} titleId="li-{g.key}" sem={g.sem} pad="flush">
		<ul class="ui-list" aria-labelledby="li-{g.key}">
			{#each g.rows as r (r.key)}
				{@const c = chip(r)}
				<ListRow
					title={r.title}
					href={r.href}
					facts={[r.hint.replace(/\.$/, ''), shown(r.where), editedBy(r)]}
					metaLines={2}
				>
					{#snippet trailing()}
						<StatusChip state={c.state} label={c.label} short />
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	</Card>
{/snippet}

{#if groups.length}<StatusKey items={CONTENT_KEY} />{/if}
{#if groups.length > 1}
	<ContentMap>
		{#each groups as g (g.key)}{@render card(g)}{/each}
	</ContentMap>
{:else if groups.length}
	{@render card(groups[0])}
{/if}
