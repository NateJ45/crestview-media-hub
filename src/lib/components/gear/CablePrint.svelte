<script lang="ts">
	// The cable schedule as printed: a plain table in Letter landscape, header row repeated on every
	// page, rows kept whole. Drawn only when printing; the screen has the DataTable.
	import type { CableRow } from '#lib/gear-cables.js';

	let { rows }: { rows: CableRow[] } = $props();

	const end = (name: string, port: string) => (port ? `${name}, ${port}` : name);
</script>

<table class="print-table">
	<thead>
		<tr>
			<th scope="col">Tag</th>
			<th scope="col">From</th>
			<th scope="col">To</th>
			<th scope="col">Kind</th>
			<th scope="col">Channels</th>
			<th scope="col">Status</th>
			<th scope="col">Label</th>
		</tr>
	</thead>
	<tbody>
		{#each rows as r (r.id)}
			<tr>
				<th scope="row">{r.tag || 'No tag'}</th>
				<td>{end(r.from, r.fromPort)}</td>
				<td>{end(r.to, r.toPort)}</td>
				<td>{r.kindWord}</td>
				<td>{r.channels}</td>
				<td>{r.status}</td>
				<td>{r.label}</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	@page {
		size: letter landscape; /* raw-ok: the printed page size */
		margin: 0.5in; /* raw-ok: the printed page margin */
	}
	.print-table {
		display: none;
		width: 100%;
		border-collapse: collapse;
	}
	.print-table th,
	.print-table td {
		padding: var(--s-1) var(--s-2);
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--ln);
	}
	.print-table thead th {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media print {
		.print-table {
			display: table;
		}
		.print-table tr {
			break-inside: avoid;
		}
		.print-table thead {
			display: table-header-group;
		}
	}
</style>
