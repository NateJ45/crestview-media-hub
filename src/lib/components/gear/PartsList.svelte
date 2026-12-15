<script lang="ts">
	// A plan's parts list: the boxes it adds (name, kind, the ports its cables need) and the cables it
	// adds grouped by kind with counts and channels. Words and counts only: no price, no cost.
	import type { partsList } from '#lib/gear-cables.js';

	let { list }: { list: ReturnType<typeof partsList> } = $props();
</script>

{#if list.boxes.length || list.cables.length}
	{#if list.boxes.length}
		<table>
			<caption>Boxes to add</caption>
			<thead>
				<tr>
					<th scope="col">Box</th>
					<th scope="col">Kind</th>
					<th scope="col">Ports or cables needed</th>
				</tr>
			</thead>
			<tbody>
				{#each list.boxes as b (b.id)}
					<tr>
						<th scope="row">{b.name}</th>
						<td>{b.kind}</td>
						<td>{b.ports || 'No cables yet'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
	{#if list.cables.length}
		<table>
			<caption>Cables to add</caption>
			<thead>
				<tr>
					<th scope="col">Kind</th>
					<th scope="col">How many</th>
					<th scope="col">Channels</th>
				</tr>
			</thead>
			<tbody>
				{#each list.cables as c (c.kind)}
					<tr>
						<th scope="row">{c.kindWord}</th>
						<td>{c.count}</td>
						<td>{c.channels}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
{:else}
	<p class="none">Nothing is planned for this plan on the map yet.</p>
{/if}

<style>
	table {
		width: 100%;
		border-collapse: collapse;
		margin-bottom: var(--s-3);
	}
	caption {
		text-align: start;
		font-weight: var(--w-semi);
		padding-bottom: var(--s-1);
	}
	th,
	td {
		padding: var(--s-2);
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--ln);
		overflow-wrap: anywhere;
	}
	/* A heading is one word that never breaks inside itself (the cells may). */
	thead th {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: normal;
	}
	.none {
		margin: 0;
		color: var(--ink2);
	}
	@media print {
		tr {
			break-inside: avoid;
		}
	}
</style>
